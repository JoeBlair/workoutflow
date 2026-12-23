// Pure weekly scheduler. A week is a LIST of focus-labelled workouts you do in any
// order (no calendar dates) — AMRAP/EMOM/TABATA × a focus. Formats rotate week to
// week for light variety; periodisation (volume/intensity ramp + deload) scales
// targets across the 8-week block. No running/cardio — the formats ARE the
// conditioning. CommonJS for `node --test`.

const { formatLabel } = require('./formats');

// Generated workout formats. 'quality' = spend the 20 min doing the work as well as
// possible (controlled, no rush) rather than racing. 4 formats so that same-focus
// days within a week always get DIFFERENT types.
const WORKOUT_FORMATS = ['amrap', 'emom', 'tabata', 'quality'];

const DAY_OPTIONS = [1, 2, 3, 4, 5, 6];
const DAYS_MIN = 1;
const DAYS_MAX = 6;
const clampDays = (d) => {
  const n = parseInt(d, 10);
  return Math.min(DAYS_MAX, Math.max(DAYS_MIN, Number.isNaN(n) ? 3 : n));
};
const daysLabel = (d) => `${d} ${d === 1 ? 'day' : 'days'} a week`;

// Smart split: full body on low day-counts, shifting to Lower/Upper as days rise.
// One workout per entry; balanced muscle frequency + recovery for each count.
const SPLITS = {
  1: ['Full body'],
  2: ['Full body', 'Full body'],
  3: ['Full body', 'Lower body', 'Upper body'],
  4: ['Lower body', 'Upper body', 'Lower body', 'Upper body'],
  5: ['Lower body', 'Upper body', 'Full body', 'Lower body', 'Upper body'],
  6: ['Lower body', 'Upper body', 'Full body', 'Lower body', 'Upper body', 'Full body'],
};

// Which muscle groups a focus draws from (null = all). Core sits in both halves.
const FOCUS_GROUPS = {
  'Full body': null,
  'Upper body': ['chest', 'back', 'shoulders', 'grip', 'core'],
  'Lower body': ['quads', 'hamstrings', 'glutes', 'calves', 'core'],
};

const BLOCK_WEEKS = 8;

// Fitness level (from onboarding) sets a baseline rep-target scalar layered on top
// of the periodisation intensity. A beginner gets ~15% lighter targets, an
// advanced user ~15% heavier — the same plan, fitted to the person.
const LEVELS = [
  { key: 'new', label: 'Just starting', blurb: 'New to training, or coming back after a break.', scalar: 0.85 },
  { key: 'returning', label: 'Fairly active', blurb: 'You train semi-regularly.', scalar: 1.0 },
  { key: 'strong', label: 'Bring it on', blurb: 'Fit, strong and consistent.', scalar: 1.15 },
];
const LEVEL_SCALAR = { new: 0.85, returning: 1.0, strong: 1.15 };
const levelScalar = (level) => LEVEL_SCALAR[level] ?? 1.0;

// Deload depth scales with training age (evidence: advanced lifters accumulate
// more fatigue near caps → deeper cut; beginners accumulate little → gentler).
// Returning = the validated −25% default.
const DELOAD_BY_LEVEL = { new: 0.8, returning: 0.75, strong: 0.65 };

// ── Periodisation: an 8-week block of two 4-week mesocycles. Weeks 1-3 build
// (ramping), week 4 deloads; the second mesocycle sits a notch higher. The block
// then RESETS — week 9 is as hard as week 1 — so difficulty can't climb forever
// (it used to keep rising with every calendar month, trained or not). Real
// progress carries over through the per-movement progression targets instead.
function weekPhase(weekIndex, level = 'returning') {
  const blockWeek = ((weekIndex % BLOCK_WEEKS) + BLOCK_WEEKS) % BLOCK_WEEKS;
  const wim = blockWeek % 4; // 0,1,2 build; 3 deload
  const meso = Math.floor(blockWeek / 4); // 0 or 1 within the block
  const type = wim === 3 ? 'deload' : wim === 2 ? 'peak' : 'build';
  const deloadBase = DELOAD_BY_LEVEL[level] ?? 0.75;
  const base = wim === 3 ? deloadBase : [0.9, 1.0, 1.1][wim];
  const intensity = Math.round((base + meso * 0.05) * 100) / 100;
  const label = type === 'deload' ? 'Deload' : type === 'peak' ? 'Peak' : 'Build';
  return { wim, meso, type, intensity, label };
}

function addDays(date, n) {
  const d = new Date(date);
  d.setDate(d.getDate() + n);
  return d;
}
function mondayOf(date) {
  const d = new Date(date);
  const dow = (d.getDay() + 6) % 7;
  return addDays(d, -dow);
}
// Which plan week (0-based) today falls in, from the plan start date.
function weekIndexFor(startISO, today = new Date()) {
  const diff = Math.round((mondayOf(today) - mondayOf(new Date(startISO))) / 86400000);
  return Math.max(0, Math.floor(diff / 7));
}

// The week's workouts for a given days-per-week count. Deterministic for
// days+weekIndex. `level` (onboarding fitness level) scales rep targets; each
// session carries the muscle region its focus draws from (for the suggester).
function weekSessions(days, weekIndex, level = 'returning') {
  const n = clampDays(days);
  const focuses = SPLITS[n] || SPLITS[3];
  const ph = weekPhase(weekIndex, level);
  const scalar = levelScalar(level);
  const seenFocus = {}; // how many times this focus has appeared earlier this week
  return focuses.map((focus, k) => {
    // Format by POSITION-IN-WEEK across 4 formats → same-focus days differ in type.
    const format = WORKOUT_FORMATS[(k + weekIndex) % WORKOUT_FORMATS.length];
    // Variety seed: 0 for the 1st Upper day, 1 for the 2nd, … (+weekIndex so it also
    // rotates week to week). The suggester uses it to pick DIFFERENT movements, so two
    // same-focus days in a week are never the same workout.
    const variant = seenFocus[focus] || 0;
    seenFocus[focus] = variant + 1;
    return {
      id: `w${weekIndex}-wo${k}`,
      kind: 'workout',
      format,
      focus,
      focusGroups: FOCUS_GROUPS[focus] || null,
      seed: variant + weekIndex,
      phaseType: ph.type, // build | peak | deload — sets the EMOM work cap
      level,
      intensity: Math.round(ph.intensity * scalar * 100) / 100, // periodisation × level
      label: `${formatLabel(format)} · ${focus}`,
    };
  });
}

module.exports = {
  DAY_OPTIONS,
  DAYS_MIN,
  DAYS_MAX,
  clampDays,
  daysLabel,
  SPLITS,
  FOCUS_GROUPS,
  LEVELS,
  LEVEL_SCALAR,
  levelScalar,
  BLOCK_WEEKS,
  addDays,
  mondayOf,
  weekIndexFor,
  weekPhase,
  weekSessions,
};
