const test = require('node:test');
const assert = require('node:assert');
const {
  LEVELS,
  SPLITS,
  FOCUS_GROUPS,
  clampDays,
  weekSessions,
  weekIndexFor,
  mondayOf,
  weekPhase,
} = require('../src/utils/schedule');

function ymd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

test('a week has one workout per chosen day, all workouts', () => {
  for (let d = 1; d <= 6; d++) {
    const s = weekSessions(d, 0);
    assert.equal(s.length, d);
    assert.ok(s.every((x) => x.kind === 'workout'));
  }
});

test('days clamp to 1–6; invalid falls back to 3', () => {
  assert.equal(clampDays(0), 1);
  assert.equal(clampDays(9), 6);
  assert.equal(clampDays('sc'), 3); // legacy goal value → default
  assert.equal(weekSessions('running', 0).length, 3);
});

test('split is smart: full body on low counts, lower/upper as days rise', () => {
  assert.deepEqual(SPLITS[1], ['Full body']);
  assert.deepEqual(SPLITS[3], ['Full body', 'Lower body', 'Upper body']);
  assert.deepEqual(SPLITS[4], ['Lower body', 'Upper body', 'Lower body', 'Upper body']);
  const focuses = weekSessions(3, 0).map((s) => s.focus);
  assert.deepEqual(focuses, ['Full body', 'Lower body', 'Upper body']);
});

test('each session carries the muscle region for its focus', () => {
  const s = weekSessions(3, 0);
  const full = s.find((x) => x.focus === 'Full body');
  const lower = s.find((x) => x.focus === 'Lower body');
  assert.equal(full.focusGroups, null); // full body = no restriction
  assert.deepEqual(lower.focusGroups, FOCUS_GROUPS['Lower body']);
  assert.ok(lower.focusGroups.includes('quads'));
  assert.ok(!lower.focusGroups.includes('chest'));
});

test('sessions are labelled by format · focus, with stable week-scoped ids', () => {
  const wo = weekSessions(3, 0)[0];
  assert.ok(/^(AMRAP|EMOM|TABATA|STRENGTH) · /.test(wo.label));
  assert.ok(wo.id.startsWith('w0-'));
  assert.notEqual(weekSessions(3, 0)[0].id, weekSessions(3, 1)[0].id);
});

test('workout formats rotate week to week (variety)', () => {
  assert.notEqual(weekSessions(3, 0)[0].format, weekSessions(3, 1)[0].format);
});

test('same-focus days within a week differ in BOTH format and variety seed', () => {
  // 4-day week = Lower, Upper, Lower, Upper
  const s = weekSessions(4, 0);
  const uppers = s.filter((x) => x.focus === 'Upper body');
  const lowers = s.filter((x) => x.focus === 'Lower body');
  assert.equal(uppers.length, 2);
  assert.notEqual(uppers[0].format, uppers[1].format); // different type
  assert.notEqual(uppers[0].seed, uppers[1].seed); // → different exercises
  assert.notEqual(lowers[0].format, lowers[1].format);
  assert.notEqual(lowers[0].seed, lowers[1].seed);
});

test("'quality' is part of the format rotation", () => {
  const formats = new Set();
  for (let wk = 0; wk < 4; wk++) for (const s of weekSessions(4, wk)) formats.add(s.format);
  assert.ok(formats.has('quality'));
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
  assert.ok(weekPhase(2).intensity > weekPhase(0).intensity);
  assert.ok(weekPhase(3).intensity < weekPhase(2).intensity);
  assert.ok(weekPhase(6).intensity > weekPhase(2).intensity);
});

test('workout rep targets scale with the week intensity', () => {
  assert.ok(weekSessions(3, 2)[0].intensity > weekSessions(3, 0)[0].intensity);
});

test('deload depth scales by level: advanced deeper, beginner gentler', () => {
  const deload = (level) => weekPhase(3, level).intensity; // week 4 = deload
  assert.ok(deload('strong') < deload('returning'));
  assert.ok(deload('returning') < deload('new'));
  // build weeks are NOT changed by level (only the deload week is)
  assert.equal(weekPhase(0, 'strong').intensity, weekPhase(0, 'new').intensity);
});

// ── fitness level (onboarding personalisation) ──
test('fitness level scales workout targets: new < returning < strong', () => {
  const at = (level) => weekSessions(3, 0, level)[0].intensity;
  assert.ok(at('new') < at('returning'));
  assert.ok(at('returning') < at('strong'));
});

test('unknown / missing level falls back to returning (scalar 1)', () => {
  const base = weekSessions(3, 0, 'returning')[0].intensity;
  assert.equal(weekSessions(3, 0)[0].intensity, base);
  assert.equal(weekSessions(3, 0, 'bogus')[0].intensity, base);
});

test('LEVELS expose three ascending options with scalars', () => {
  assert.equal(LEVELS.length, 3);
  assert.deepEqual(LEVELS.map((l) => l.key), ['new', 'returning', 'strong']);
  assert.ok(LEVELS[0].scalar < LEVELS[2].scalar);
});

test('difficulty resets at the start of every 8-week block', () => {
  for (const level of ['new', 'returning', 'strong']) {
    for (let w = 0; w < 8; w++) {
      assert.equal(weekPhase(w + 8, level).intensity, weekPhase(w, level).intensity, `${level} week ${w + 9}`);
      assert.equal(weekPhase(w + 16, level).intensity, weekPhase(w, level).intensity);
      assert.equal(weekPhase(w + 8, level).type, weekPhase(w, level).type);
    }
  }
  // Half a year in, it's no harder than the hardest week of the first block.
  const maxFirstBlock = Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((w) => weekPhase(w).intensity));
  assert.ok(weekPhase(25).intensity <= maxFirstBlock);
});
