// Pure weekly scheduler. A week is a LIST of focus-labelled sessions you do in any
// order (no calendar dates) — workouts (AMRAP/EMOM/TABATA × a focus) and runs
// (easy/long/speed/tempo). Formats rotate week to week for light variety; real
// periodisation (volume/intensity ramp + deload) is the next pass.
// No imports; CommonJS for `node --test`.

const FORMATS = ['amrap', 'emom', 'tabata'];

const RUN_LABEL = {
  easy: 'Easy run',
  long: 'Long run',
  speed: 'Speed session',
  tempo: 'Tempo run',
};

// Per-goal weekly composition: workout focuses (one session each) + run types.
const GOALS = {
  running: {
    key: 'running',
    label: 'Improve running',
    blurb: '4 runs + 2 workouts a week.',
    workoutFocuses: ['Full body', 'Core'],
    runs: ['long', 'speed', 'tempo', 'easy'],
  },
  sc: {
    key: 'sc',
    label: 'Strength & conditioning',
    blurb: '3 workouts + 3 runs a week.',
    workoutFocuses: ['Full body', 'Lower body', 'Upper body'],
    runs: ['long', 'speed', 'easy'],
  },
  strength: {
    key: 'strength',
    label: 'Strength',
    blurb: '5 workouts + 1 run a week.',
    workoutFocuses: ['Lower body', 'Upper body', 'Full body', 'Lower body', 'Upper body'],
    runs: ['easy'],
  },
};

const GOAL_LIST = [GOALS.running, GOALS.sc, GOALS.strength];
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

// ── Periodisation: 4-week mesocycles. Weeks 1-3 build (ramping), week 4 deloads.
// intensity scales workout targets + run volume; it rises across the block, with a
// clear easy week every 4th week.
function weekPhase(weekIndex) {
  const wim = weekIndex % 4; // 0,1,2 build; 3 deload
  const meso = Math.floor(weekIndex / 4);
  const type = wim === 3 ? 'deload' : wim === 2 ? 'peak' : 'build';
  const base = wim === 3 ? 0.75 : [0.9, 1.0, 1.1][wim];
  const intensity = Math.round((base + meso * 0.05) * 100) / 100;
  const label = type === 'deload' ? 'Deload' : type === 'peak' ? 'Peak' : 'Build';
  return { wim, meso, type, intensity, label };
}

// Run prescription that ramps with the block (deload weeks pull it back).
function runDetail(runType, weekIndex) {
  const ph = weekPhase(weekIndex);
  const dl = ph.type === 'deload';
  if (runType === 'long') {
    let m = 35 + weekIndex * 3;
    if (dl) m = Math.round(m * 0.6);
    return `${m} min`;
  }
  if (runType === 'tempo') {
    let m = 12 + weekIndex;
    if (dl) m = Math.max(8, Math.round(m * 0.6));
    return `${m} min`;
  }
  if (runType === 'speed') {
    const reps = Math.max(4, Math.round(6 * ph.intensity));
    return `${reps}×400m`;
  }
  return '25 min'; // easy stays easy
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

// The labelled sessions for a given plan week. Deterministic for goal+weekIndex.
// `level` (onboarding fitness level) scales workout rep targets to the person.
function weekSessions(goal, weekIndex, level = 'returning') {
  const g = GOALS[goal] || GOALS.sc;
  const ph = weekPhase(weekIndex);
  const scalar = levelScalar(level);
  const sessions = [];
  g.workoutFocuses.forEach((focus, k) => {
    const format = FORMATS[(k + weekIndex) % FORMATS.length]; // rotates week to week
    sessions.push({
      id: `w${weekIndex}-wo${k}`,
      kind: 'workout',
      format,
      focus,
      intensity: Math.round(ph.intensity * scalar * 100) / 100, // periodisation × level
      label: `${format.toUpperCase()} · ${focus}`,
    });
  });
  g.runs.forEach((rt, k) => {
    sessions.push({
      id: `w${weekIndex}-run${k}`,
      kind: 'run',
      runType: rt,
      detail: runDetail(rt, weekIndex),
      label: RUN_LABEL[rt] || 'Run',
    });
  });
  return sessions;
}

module.exports = {
  GOALS,
  GOAL_LIST,
  LEVELS,
  LEVEL_SCALAR,
  levelScalar,
  BLOCK_WEEKS,
  RUN_LABEL,
  addDays,
  mondayOf,
  weekIndexFor,
  weekPhase,
  runDetail,
  weekSessions,
};
