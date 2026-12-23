const test = require('node:test');
const assert = require('node:assert');
const { buildTimeline, pickFormat, exerciseCount, emomMinuteMoves } = require('../src/utils/formats');

// Station shape — matches what suggest.buildWorkout produces (movement + unit + target).
function st(id, name, target, unit = 'reps') {
  return { movement: { id, name, cue: 'do it' }, unit, target };
}
const ex = [st(1, 'Squat', 12), st(2, 'Push-Up', 12), st(3, 'Swing', 20), st(4, 'Plank', 30, 'sec')];

test('AMRAP: single 20-min work block, round-counted, holds the station list', () => {
  const t = buildTimeline('amrap', ex);
  assert.equal(t.totalSeconds, 1200);
  assert.equal(t.roundCounted, true);
  assert.equal(t.segments.length, 1);
  assert.equal(t.exercises.length, 4);
});

test('EMOM: 20 one-minute work intervals = 1200s, each with a station + target', () => {
  const t = buildTimeline('emom', ex);
  assert.equal(t.segments.length, 20);
  assert.ok(t.segments.every((s) => s.phase === 'work' && s.seconds === 60));
  assert.equal(t.totalSeconds, 1200);
  assert.equal(t.segments[0].exercise.movement.name, 'Squat');
  assert.equal(t.segments[0].targetReps, 12);
  assert.equal(t.segments[4].exercise.movement.name, 'Squat'); // wraps every 4
});

test('TABATA: 4 blocks of 8×(20/10), a 60s rest between blocks and a 20s log beat at the end', () => {
  const t = buildTimeline('tabata', ex);
  assert.equal(t.blocks, 4);
  // 4 blocks × 16 (8 work + 8 rest) + 3 block-rests + 1 final log beat = 68
  assert.equal(t.segments.length, 4 * 16 + 4);
  assert.equal(t.totalSeconds, 4 * 240 + 3 * 60 + 20);
  const work = t.segments.filter((s) => s.phase === 'work');
  assert.equal(work.length, 32);
  assert.ok(work.every((s) => s.seconds === 20));
  const rests = t.segments.filter((s) => s.phase === 'rest');
  assert.equal(rests.length, 32);
  assert.ok(rests.every((s) => s.exercise)); // exercise always shown in rest
});

test('TABATA has no rep targets anywhere; each rep block offers one optional log', () => {
  const t = buildTimeline('tabata', ex);
  assert.ok(t.segments.every((s) => s.targetReps == null));
  const logs = t.segments.filter((s) => s.logExercise);
  // Squat, Push-Up, Swing are loggable; the Plank (timed) block isn't.
  assert.deepStrictEqual(logs.map((s) => s.logExercise.movement.name), ['Squat', 'Push-Up', 'Swing']);
  assert.equal(t.segments[t.segments.length - 1].phase, 'block-log');
});

test('TABATA single exercise = one block plus its log beat', () => {
  const t = buildTimeline('tabata', [ex[0]]);
  assert.equal(t.blocks, 1);
  assert.equal(t.totalSeconds, 240 + 20);
});

test('QUALITY: round-counted 20-min block (AMRAP-shaped, own format tag)', () => {
  const t = buildTimeline('quality', ex);
  assert.equal(t.format, 'quality');
  assert.equal(t.roundCounted, true);
  assert.equal(t.totalSeconds, 1200);
  assert.equal(t.exercises.length, 4);
});

test('emomMinuteMoves: circuit = all every minute; rotating cycles; death-by grows', () => {
  const circuit = { repScheme: 'emom_circuit', movements: [{ name: 'A', reps: 4 }, { name: 'B', reps: 8 }] };
  assert.deepEqual(emomMinuteMoves(circuit, 3).map((m) => m.name), ['A', 'B']);

  const rotating = { repScheme: 'emom_rotating', movements: [{ name: 'A', reps: 50 }, { name: 'B', reps: 20 }, { name: 'C', reps: 20 }] };
  assert.equal(emomMinuteMoves(rotating, 1)[0].name, 'A');
  assert.equal(emomMinuteMoves(rotating, 4)[0].name, 'Rest'); // rest ends each 4-min cycle
  assert.equal(emomMinuteMoves(rotating, 5)[0].name, 'A'); // next cycle starts

  const deathBy = { repScheme: 'death_by', movements: [{ name: 'Burpee', reps: 3, incrementPerMin: 1 }] };
  assert.equal(emomMinuteMoves(deathBy, 1)[0].reps, 3);
  assert.equal(emomMinuteMoves(deathBy, 5)[0].reps, 7); // 3 + 4×1
});

test('pickFormat rotates and never repeats yesterday', () => {
  assert.equal(pickFormat(0), 'amrap');
  assert.equal(pickFormat(1), 'emom');
  assert.equal(pickFormat(2), 'tabata');
  assert.notEqual(pickFormat(0, 'amrap'), 'amrap');
});

test('exerciseCount stays ≤5 for every format', () => {
  for (const f of ['amrap', 'emom', 'tabata', 'quality']) {
    assert.ok(exerciseCount(f) >= 1 && exerciseCount(f) <= 5);
  }
});
