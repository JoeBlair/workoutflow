const test = require('node:test');
const assert = require('node:assert');
const { buildWorkout, pickExercises, matchesEquipment, swapExercise } = require('../src/utils/suggest');
const { computeStreak, dayKey } = require('../src/utils/streak');

const gap = [
  { name: 'quads', deficitToFloor: 10 },
  { name: 'shoulders', deficitToFloor: 9 },
  { name: 'back', deficitToFloor: 8 },
  { name: 'core', deficitToFloor: 7 },
  { name: 'chest', deficitToFloor: 6 },
  { name: 'grip', deficitToFloor: -2 }, // met → ignored
];

function mv(id, pattern, category, complexity, muscle, extra = {}) {
  return {
    id,
    name: id,
    pattern,
    category,
    measure: 'reps',
    target: 12,
    complexity,
    complexOnly: false,
    muscles: [{ name: muscle, emphasis: 'primary' }],
    ...extra,
  };
}

const movements = [
  mv('squat_bw', 'squat', 'bodyweight', 'low', 'quads'),
  mv('squat_kb', 'squat', 'kettlebell', 'high', 'quads'),
  mv('squat_db', 'squat', 'dumbbell', 'medium', 'quads'),
  mv('press_kb', 'press', 'kettlebell', 'medium', 'shoulders'),
  mv('row_db', 'pull', 'dumbbell', 'low', 'back'),
  mv('plank', 'core', 'bodyweight', 'low', 'core', { measure: 'time', target: 40 }),
  mv('pushup', 'press', 'bodyweight', 'low', 'chest'),
];

test('matchesEquipment: bodyweight always; category-specific otherwise', () => {
  assert.equal(matchesEquipment('bodyweight', new Set()), true);
  assert.equal(matchesEquipment('kettlebell', new Set()), false);
  assert.equal(matchesEquipment('kettlebell', new Set(['dumbbell'])), false);
  assert.equal(matchesEquipment('kettlebell', new Set(['kettlebell'])), true);
});

test('buildWorkout: AMRAP wants 4 exercises, EMOM 3', () => {
  const a = buildWorkout({ format: 'amrap', gap, movements, selectedEquip: new Set(['kettlebell', 'dumbbell']) });
  assert.equal(a.exercises.length, 4);
  const e = buildWorkout({ format: 'emom', gap, movements, selectedEquip: new Set(['kettlebell', 'dumbbell']) });
  assert.equal(e.exercises.length, 3);
});

test('REGRESSION: dumbbell-only never picks kettlebell moves', () => {
  const w = buildWorkout({ format: 'amrap', gap, movements, selectedEquip: new Set(['dumbbell']) });
  for (const x of w.exercises) {
    assert.notEqual(x.movement.category, 'kettlebell');
    assert.ok(['dumbbell', 'bodyweight'].includes(x.movement.category));
  }
});

test('variety: no repeated pattern when alternatives exist', () => {
  const w = buildWorkout({ format: 'amrap', gap, movements, selectedEquip: new Set(['kettlebell', 'dumbbell']) });
  const patterns = w.exercises.map((x) => x.movement.pattern);
  assert.equal(new Set(patterns).size, patterns.length, `dup: ${patterns}`);
});

test('targets + units come from the movement (time vs reps)', () => {
  const w = buildWorkout({ format: 'amrap', gap, movements, selectedEquip: new Set(['kettlebell', 'dumbbell']) });
  const core = w.exercises.find((x) => x.targetGroup === 'core');
  assert.equal(core.unit, 'sec');
  assert.equal(core.target, 40);
  const quad = w.exercises.find((x) => x.targetGroup === 'quads');
  assert.equal(quad.unit, 'reps');
  assert.equal(quad.target, 12);
});

test('focusGroups restricts the session to that muscle region', () => {
  // Lower-body day: only quads/core are in the region here → never picks upper moves.
  const lower = buildWorkout({
    format: 'amrap',
    gap,
    movements,
    selectedEquip: new Set(['kettlebell', 'dumbbell']),
    focusGroups: ['quads', 'hamstrings', 'glutes', 'calves', 'core'],
  });
  for (const x of lower.exercises) {
    assert.ok(['quads', 'core'].includes(x.targetGroup), `unexpected ${x.targetGroup}`);
  }
  // Upper-body day: never picks quads.
  const upper = buildWorkout({
    format: 'amrap',
    gap,
    movements,
    selectedEquip: new Set(['kettlebell', 'dumbbell']),
    focusGroups: ['chest', 'back', 'shoulders', 'grip', 'core'],
  });
  assert.ok(upper.exercises.every((x) => x.targetGroup !== 'quads'));
  assert.ok(upper.exercises.some((x) => ['shoulders', 'back', 'chest', 'core'].includes(x.targetGroup)));
});

test('quality format mixes in mobility; other formats exclude it', () => {
  const withMob = [...movements, mv('mob_core', 'core', 'bodyweight', 'low', 'core', { mobility: true })];
  const q = buildWorkout({ format: 'quality', gap, movements: withMob, selectedEquip: new Set() });
  assert.ok(q.exercises.some((x) => x.movement.mobility), 'quality should include a mobility move');
  const a = buildWorkout({ format: 'amrap', gap, movements: withMob, selectedEquip: new Set() });
  assert.ok(a.exercises.every((x) => !x.movement.mobility), 'amrap should have no mobility moves');
});

test('no equipment → bodyweight only', () => {
  const w = buildWorkout({ format: 'amrap', gap, movements, selectedEquip: new Set() });
  for (const x of w.exercises) assert.equal(x.movement.category, 'bodyweight');
});

test('shuffle: a different roll can change the assembly', () => {
  const eq = new Set(['kettlebell', 'dumbbell']);
  const a = pickExercises({ gap, movements, selectedEquip: eq, count: 4, roll: 0 });
  const b = pickExercises({ gap, movements, selectedEquip: eq, count: 4, roll: 1 });
  const aQ = a.find((x) => x.targetGroup === 'quads').movement.id;
  const bQ = b.find((x) => x.targetGroup === 'quads').movement.id;
  assert.notEqual(aQ, bQ);
});

// ---- streak ----
function sess(daysAgo) {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return { date: dayKey(d), completedAt: new Date().toISOString() };
}
test('streak: counts consecutive days incl. today', () => {
  assert.equal(computeStreak([sess(0), sess(1), sess(2)]), 3);
});
test('streak: today not done yet still counts up to yesterday', () => {
  assert.equal(computeStreak([sess(1), sess(2)]), 2);
});
test('streak: breaks on a gap', () => {
  assert.equal(computeStreak([sess(0), sess(1), sess(3)]), 2);
});
test('streak: zero when nothing completed', () => {
  assert.equal(computeStreak([]), 0);
});

test('swapExercise: replaces with another move for the same muscle group and kit', () => {
  const equip = new Set(['kettlebell', 'dumbbell']);
  const w = buildWorkout({ format: 'amrap', gap, movements, selectedEquip: equip });
  const i = w.exercises.findIndex((x) => x.targetGroup === 'quads');
  const swapped = swapExercise({ exercises: w.exercises, index: i, movements, selectedEquip: equip });
  assert.ok(swapped);
  assert.notEqual(swapped[i].movement.id, w.exercises[i].movement.id);
  assert.ok(swapped[i].movement.muscles.some((m) => m.name === 'quads'));
  // other slots untouched
  w.exercises.forEach((x, j) => j !== i && assert.equal(swapped[j].movement.id, x.movement.id));
});

test('swapExercise: repeated swaps cycle back to the original', () => {
  const equip = new Set(['kettlebell', 'dumbbell']);
  const w = buildWorkout({ format: 'amrap', gap, movements, selectedEquip: equip });
  const i = w.exercises.findIndex((x) => x.targetGroup === 'quads');
  let ex = w.exercises;
  const seen = new Set([ex[i].movement.id]);
  for (let n = 0; n < 3; n++) {
    ex = swapExercise({ exercises: ex, index: i, movements, selectedEquip: equip });
    seen.add(ex[i].movement.id);
  }
  assert.equal(ex[i].movement.id, w.exercises[i].movement.id); // 3 quad moves → back to start
  assert.equal(seen.size, 3);
});

test('swapExercise: respects kit and returns null with no alternative', () => {
  const none = new Set();
  const w = buildWorkout({ format: 'amrap', gap, movements, selectedEquip: none });
  const i = w.exercises.findIndex((x) => x.targetGroup === 'quads');
  // bodyweight only: squat_bw is the only quad move
  assert.equal(swapExercise({ exercises: w.exercises, index: i, movements, selectedEquip: none }), null);
});

test('swapExercise: never duplicates a move already in the session', () => {
  const equip = new Set(['kettlebell', 'dumbbell']);
  const ex = [
    { movement: movements.find((m) => m.id === 'squat_bw'), unit: 'reps', target: 12, targetGroup: 'quads' },
    { movement: movements.find((m) => m.id === 'squat_db'), unit: 'reps', target: 12, targetGroup: 'quads' },
  ];
  const out = swapExercise({ exercises: ex, index: 0, movements, selectedEquip: equip });
  assert.equal(out[0].movement.id, 'squat_kb');
});

test('full body still fills when every muscle group has met its weekly floor', () => {
  const metGap = gap.map((g) => ({ ...g, deficitToFloor: -5 }));
  const w = buildWorkout({ format: 'amrap', gap: metGap, movements, selectedEquip: new Set(['kettlebell', 'dumbbell']) });
  assert.equal(w.exercises.length, 4);
});

test('a short region fills its full count from any eligible move in that region', () => {
  // Only quads + core have bodyweight moves here; four slots must still fill.
  const w = buildWorkout({ format: 'amrap', gap, movements, selectedEquip: new Set() });
  const bwPool = movements.filter((m) => m.category === 'bodyweight').length;
  assert.equal(w.exercises.length, Math.min(4, bwPool));
});

const { slotSeconds } = require('../src/utils/formats');

test('EMOM work fits 40s in build weeks and 30s in deload weeks, both sides counted', () => {
  const lunge = mv('lunge_u', 'lunge', 'bodyweight', 'low', 'quads', { unilateral: true, target: 12, secondsPerRep: 2.5 });
  const plank = mv('side_plank', 'core', 'bodyweight', 'low', 'core', { unilateral: true, measure: 'time', target: 30 });
  const lib = [lunge, plank, mv('pushup2', 'press', 'bodyweight', 'low', 'chest', { target: 30, secondsPerRep: 2.5 })];
  const build = buildWorkout({ format: 'emom', gap, movements: lib, selectedEquip: new Set(), intensity: 1.2, phaseType: 'build' });
  const deload = buildWorkout({ format: 'emom', gap, movements: lib, selectedEquip: new Set(), intensity: 1.2, phaseType: 'deload' });
  for (const x of build.exercises) assert.ok(slotSeconds(x.movement, x.unit, x.target) <= 40, `${x.movement.id} ${x.target}`);
  for (const x of deload.exercises) assert.ok(slotSeconds(x.movement, x.unit, x.target) <= 30, `${x.movement.id} ${x.target}`);
  const t = (w, id) => w.exercises.find((x) => x.movement.id === id).target;
  assert.equal(t(build, 'lunge_u'), 8); // 8 × 2.5 s × 2 sides = 40 s
  assert.equal(t(deload, 'lunge_u'), 6); // easier week really is easier
  assert.equal(t(build, 'side_plank'), 20); // 20 s per side
  assert.equal(t(deload, 'side_plank'), 15);
});

test('caps only apply to EMOM', () => {
  const lib = [mv('pushup3', 'press', 'bodyweight', 'low', 'chest', { target: 30, secondsPerRep: 2.5 })];
  const w = buildWorkout({ format: 'amrap', gap, movements: lib, selectedEquip: new Set(), phaseType: 'deload' });
  assert.equal(w.exercises[0].target, 30);
});

test('swapExercise applies the same EMOM cap', () => {
  const lib = [
    mv('sq_a', 'squat', 'bodyweight', 'low', 'quads', { target: 30, secondsPerRep: 2.5 }),
    mv('sq_b', 'squat', 'bodyweight', 'low', 'quads', { target: 30, secondsPerRep: 3 }),
    mv('sq_c', 'lunge', 'bodyweight', 'low', 'quads', { target: 30, secondsPerRep: 3, unilateral: true }),
    mv('sq_d', 'squat', 'bodyweight', 'low', 'quads', { target: 30, secondsPerRep: 4 }),
  ];
  const w = buildWorkout({ format: 'emom', gap, movements: lib, selectedEquip: new Set(), phaseType: 'deload' });
  const i = w.exercises.findIndex((x) => x.targetGroup === 'quads');
  let cur = w.exercises;
  for (let n = 0; n < 4; n++) {
    cur = swapExercise({ exercises: cur, index: i, movements: lib, selectedEquip: new Set(), format: 'emom', phaseType: 'deload' });
    assert.ok(cur, 'an alternative exists');
    assert.ok(slotSeconds(cur[i].movement, cur[i].unit, cur[i].target) <= 30, cur[i].movement.id);
  }
});

test('beginners never get high-skill moves, generated or swapped', () => {
  const lib = [
    mv('pistol', 'squat', 'bodyweight', 'high', 'quads'),
    mv('bw_squat', 'squat', 'bodyweight', 'low', 'quads'),
    mv('split', 'lunge', 'bodyweight', 'medium', 'quads', { unilateral: true }),
    mv('hspu', 'press', 'bodyweight', 'high', 'shoulders'),
    mv('pike', 'press', 'bodyweight', 'medium', 'shoulders'),
  ];
  for (let roll = 0; roll < 6; roll++) {
    const w = buildWorkout({ format: 'amrap', gap, movements: lib, selectedEquip: new Set(), roll, level: 'new' });
    assert.ok(w.exercises.every((x) => x.movement.complexity !== 'high'), `roll ${roll}`);
    w.exercises.forEach((_, i) => {
      let cur = w.exercises;
      for (let n = 0; n < 3; n++) {
        cur = swapExercise({ exercises: cur, index: i, movements: lib, selectedEquip: new Set(), level: 'new' }) || cur;
        assert.notEqual(cur[i].movement.complexity, 'high');
      }
    });
  }
  // Other levels can still get them.
  const strong = buildWorkout({ format: 'amrap', gap, movements: lib, selectedEquip: new Set(), level: 'strong' });
  assert.equal(strong.exercises.length, 4);
});
