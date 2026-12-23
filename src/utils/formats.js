// Pure format engine — builds the work/rest timeline for the three session
// formats. No React imports; CommonJS so `node --test` runs it directly.
// See planning/SPEC + the v2 plan. 20 minutes is the fixed working budget.

const TOTAL = 20 * 60; // 1200s working budget

// EMOM: every-minute-on-the-minute. interval length defaults to 60s; 20 intervals.
const EMOM_INTERVAL = 60;
const EMOM_INTERVALS = 20;

// TABATA: 8 × (20s work / 10s rest) per 4-min block, 60s between blocks.
const TAB_WORK = 20;
const TAB_REST = 10;
const TAB_ROUNDS = 8;
const TAB_BLOCK_REST = 60;
const TAB_FINAL_LOG = 20; // short beat after the last block to (optionally) log it

// A segment the execution screen walks: { phase, seconds, exercise?, targetReps?, label, ... }
// phase ∈ 'work' | 'rest' | 'block-rest'.

function buildAmrap(exercises) {
  // AMRAP is round-counted, not segment-walked: one 20-min work block, the whole
  // exercise list is a round. The screen shows the list + a round counter.
  return {
    format: 'amrap',
    roundCounted: true,
    totalSeconds: TOTAL,
    exercises,
    segments: [{ phase: 'work', seconds: TOTAL, label: 'AMRAP', exercises }],
  };
}

function buildEmom(exercises) {
  const segments = [];
  for (let i = 0; i < EMOM_INTERVALS; i++) {
    const ex = exercises[i % exercises.length];
    segments.push({
      phase: 'work',
      seconds: EMOM_INTERVAL,
      exercise: ex,
      targetReps: ex?.unit === 'sec' ? null : ex?.target ?? null,
      label: `Min ${i + 1}`,
      intervalIndex: i,
    });
  }
  return {
    format: 'emom',
    roundCounted: false,
    totalSeconds: EMOM_INTERVAL * EMOM_INTERVALS,
    exercises,
    segments,
  };
}

// Tabata has NO rep targets: 20 s all-out is the prescription. After each block
// you can optionally log one number (about how many reps per round); untouched
// values are never logged, so they can't skew progression.
function buildTabata(exercises) {
  const blocks = Math.min(4, Math.max(1, exercises.length));
  const segments = [];
  for (let b = 0; b < blocks; b++) {
    const ex = exercises[b % exercises.length];
    const loggable = ex?.unit !== 'sec'; // holds have nothing to count
    for (let r = 0; r < TAB_ROUNDS; r++) {
      // work: just move + watch the clock (no dial)
      segments.push({
        phase: 'work',
        seconds: TAB_WORK,
        exercise: ex,
        label: `Block ${b + 1} · ${r + 1}/${TAB_ROUNDS}`,
        blockIndex: b,
        round: r + 1,
        rounds: TAB_ROUNDS,
      });
      // 10 s rest: just breathe (no dial, no target)
      segments.push({
        phase: 'rest',
        seconds: TAB_REST,
        exercise: ex,
        label: 'Rest',
        blockIndex: b,
        round: r + 1,
        rounds: TAB_ROUNDS,
      });
    }
    // 60 s between blocks (previews the next block), or a short beat after the
    // last one — either way the place to optionally log the block just done.
    const last = b === blocks - 1;
    segments.push({
      phase: last ? 'block-log' : 'block-rest',
      seconds: last ? TAB_FINAL_LOG : TAB_BLOCK_REST,
      exercise: last ? ex : exercises[(b + 1) % exercises.length],
      logExercise: loggable ? ex : null,
      label: last ? 'Log that block' : 'Block rest',
      blockIndex: b,
      round: TAB_ROUNDS,
      rounds: TAB_ROUNDS,
    });
  }
  const totalSeconds = segments.reduce((s, seg) => s + seg.seconds, 0);
  return { format: 'tabata', roundCounted: false, totalSeconds, exercises, segments, blocks };
}

// "For quality" — a 20-min block done unhurried (controlled rounds, good form). Same
// round-counted shape as AMRAP under the hood; the framing/copy differ in the UI.
function buildQuality(exercises) {
  return { ...buildAmrap(exercises), format: 'quality' };
}

function buildTimeline(format, exercises) {
  if (format === 'amrap') return buildAmrap(exercises);
  if (format === 'quality') return buildQuality(exercises);
  if (format === 'emom') return buildEmom(exercises);
  if (format === 'tabata') return buildTabata(exercises);
  throw new Error(`unknown format: ${format}`);
}

// Format rotation: app-chosen, varied day to day, not yesterday's. `seed` is a day
// index (or any integer); `last` is yesterday's format (optional) to avoid repeats.
const FORMATS = ['amrap', 'emom', 'tabata', 'quality'];
function pickFormat(seed, last = null) {
  let f = FORMATS[((seed % FORMATS.length) + FORMATS.length) % FORMATS.length];
  if (f === last) f = FORMATS[(FORMATS.indexOf(f) + 1) % FORMATS.length];
  return f;
}

// The movements (with the correct per-minute reps) for minute `n` of a named EMOM
// library workout. Handles the three EMOM shapes: circuit (all moves every minute),
// rotating (one move per minute, cycling), and death-by (reps grow each minute).
function emomMinuteMoves(workout, n) {
  const ms = workout.movements || [];
  if (workout.repScheme === 'emom_circuit') return ms.map((m) => ({ name: m.name, reps: m.reps ?? null }));
  if (workout.repScheme === 'death_by')
    return ms.map((m) => ({
      name: m.name,
      reps: (m.reps || 0) + (m.incrementPerMin ? (n - 1) * m.incrementPerMin : 0),
    }));
  if (ms.length === 0) return [];
  // rotating: one movement per minute, with a REST minute ending each cycle (so a
  // 3-move workout is a 4-min cycle, a 7-move workout an 8-min cycle — matching how
  // these WODs are written).
  const cycle = ms.length + 1;
  const pos = (n - 1) % cycle;
  if (pos >= ms.length) return [{ name: 'Rest', reps: null }];
  const m = ms[pos];
  return [{ name: m.name, reps: m.reps ?? null }];
}

// User-facing format labels. The `quality` format is surfaced as "STRENGTH" —
// "quality" isn't self-explanatory to new users (the key stays `quality`).
const FORMAT_LABELS = {
  amrap: 'AMRAP',
  emom: 'EMOM',
  tabata: 'TABATA',
  quality: 'STRENGTH',
  for_time: 'FOR TIME',
};
function formatLabel(format) {
  return FORMAT_LABELS[format] || String(format).toUpperCase();
}

// ── Dose: how much work one slot may ask for ──
// EMOM work must leave rest inside the minute. Easier (deload) weeks get a lower
// cap, so they really are easier — a flat cap would give the same reps every week.
const EMOM_WORK_CAP = { build: 40, peak: 40, deload: 30 };

// Max seconds of work per slot for this format/week, or null when uncapped.
function workCapSeconds(format, phaseType = 'build') {
  if (format === 'emom') return EMOM_WORK_CAP[phaseType] ?? EMOM_WORK_CAP.build;
  return null;
}

// Fallback for movements without a measured pace.
const DEFAULT_SECONDS_PER_REP = 2.5;
const sidesOf = (movement) => (movement && movement.unilateral ? 2 : 1);

// Seconds of work a prescription takes, counting both sides of unilateral moves.
function slotSeconds(movement, unit, target) {
  if (unit === 'sec') return target * sidesOf(movement);
  return target * (movement.secondsPerRep || DEFAULT_SECONDS_PER_REP) * sidesOf(movement);
}

// Largest target (reps, or seconds per side for holds) that fits in `cap` seconds.
// 0 means not even one rep fits — the move can't be used in that slot.
function maxTargetFor(movement, unit, cap) {
  if (cap == null) return Infinity;
  if (unit === 'sec') return Math.floor(cap / sidesOf(movement));
  return Math.floor(cap / ((movement.secondsPerRep || DEFAULT_SECONDS_PER_REP) * sidesOf(movement)));
}

// How many exercises a format wants (≤5, simple).
function exerciseCount(format) {
  if (format === 'amrap') return 4; // a round of 4
  if (format === 'quality') return 4; // controlled rounds of 4
  if (format === 'emom') return 3; // rotated across the minutes
  return 4; // tabata: one per 4-min block
}

module.exports = {
  TOTAL,
  buildTimeline,
  buildAmrap,
  buildEmom,
  buildTabata,
  pickFormat,
  exerciseCount,
  emomMinuteMoves,
  formatLabel,
  FORMAT_LABELS,
  EMOM_WORK_CAP,
  workCapSeconds,
  slotSeconds,
  maxTargetFor,
  FORMATS,
};
