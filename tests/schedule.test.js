const test = require('node:test');
const assert = require('node:assert');
const { GOALS, LEVELS, weekSessions, weekIndexFor, mondayOf, weekPhase, runDetail } = require('../src/utils/schedule');

function ymd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

test('each goal week has the right workout/run mix (6 sessions)', () => {
  const mix = (goal) => {
    const s = weekSessions(goal, 0);
    return {
      workout: s.filter((x) => x.kind === 'workout').length,
      run: s.filter((x) => x.kind === 'run').length,
    };
  };
  assert.deepEqual(mix('strength'), { workout: 5, run: 1 });
  assert.deepEqual(mix('sc'), { workout: 3, run: 3 });
  assert.deepEqual(mix('running'), { workout: 2, run: 4 });
});

test('sessions are labelled by focus / run type, with stable ids', () => {
  const s = weekSessions('sc', 0);
  const wo = s.find((x) => x.kind === 'workout');
  assert.ok(/^(AMRAP|EMOM|TABATA) · /.test(wo.label));
  assert.ok(wo.id.startsWith('w0-'));
  const run = s.find((x) => x.kind === 'run');
  assert.ok(['Easy run', 'Long run', 'Speed session', 'Tempo run'].includes(run.label));
});

test('workout formats rotate week to week (variety pre-periodisation)', () => {
  const f0 = weekSessions('sc', 0).find((x) => x.kind === 'workout').format;
  const f1 = weekSessions('sc', 1).find((x) => x.kind === 'workout').format;
  assert.notEqual(f0, f1);
});

test('session ids are week-scoped (so completions do not bleed across weeks)', () => {
  assert.notEqual(weekSessions('sc', 0)[0].id, weekSessions('sc', 1)[0].id);
});

test('weekIndexFor counts weeks from the plan start', () => {
  const start = '2026-06-22'; // Monday
  assert.equal(weekIndexFor(start, new Date('2026-06-24')), 0);
  assert.equal(weekIndexFor(start, new Date('2026-06-30')), 1);
});

test('mondayOf snaps to Monday', () => {
  assert.equal(ymd(mondayOf(new Date('2026-06-24'))), '2026-06-22');
});

// ── periodisation ──
test('weeks 4 and 8 deload; build weeks ramp; block progresses', () => {
  assert.equal(weekPhase(3).type, 'deload');
  assert.equal(weekPhase(7).type, 'deload');
  assert.equal(weekPhase(0).type, 'build');
  // build ramps within a meso, deload pulls back
  assert.ok(weekPhase(2).intensity > weekPhase(0).intensity);
  assert.ok(weekPhase(3).intensity < weekPhase(2).intensity);
  // second mesocycle peak is harder than the first
  assert.ok(weekPhase(6).intensity > weekPhase(2).intensity);
});

test('workout rep targets scale with the week intensity', () => {
  const w0 = weekSessions('sc', 0).find((s) => s.kind === 'workout');
  const w2 = weekSessions('sc', 2).find((s) => s.kind === 'workout');
  assert.ok(w2.intensity > w0.intensity);
});

test('long run gets longer across build, shorter on deload', () => {
  const min = (i) => parseInt(runDetail('long', i), 10);
  assert.ok(min(2) > min(0)); // ramps
  assert.ok(min(3) < min(2)); // deload pulls back
});

// ── fitness level (onboarding personalisation) ──
test('fitness level scales workout targets: new < returning < strong', () => {
  const at = (level) => weekSessions('sc', 0, level).find((s) => s.kind === 'workout').intensity;
  assert.ok(at('new') < at('returning'));
  assert.ok(at('returning') < at('strong'));
});

test('unknown / missing level falls back to returning (scalar 1)', () => {
  const base = weekSessions('sc', 0, 'returning')[0].intensity;
  assert.equal(weekSessions('sc', 0)[0].intensity, base);
  assert.equal(weekSessions('sc', 0, 'bogus')[0].intensity, base);
});

test('LEVELS expose three ascending options with scalars', () => {
  assert.equal(LEVELS.length, 3);
  assert.deepEqual(LEVELS.map((l) => l.key), ['new', 'returning', 'strong']);
  assert.ok(LEVELS[0].scalar < LEVELS[2].scalar);
});

