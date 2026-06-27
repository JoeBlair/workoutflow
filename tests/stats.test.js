const test = require('node:test');
const assert = require('node:assert');
const { weeklyVolume } = require('../src/utils/stats');

const TODAY = new Date('2026-06-27'); // a Saturday

test('returns exactly `weeks` buckets, oldest first', () => {
  const b = weeklyVolume([], 8, TODAY);
  assert.equal(b.length, 8);
  assert.ok(b[0].weekStart < b[7].weekStart);
});

test('sums reps and counts sessions into the right week', () => {
  const sessions = [
    { date: '2026-06-22', totalReps: 100 }, // Mon this week
    { date: '2026-06-27', totalReps: 50 }, //  Sat this week
    { date: '2026-06-15', totalReps: 30 }, // last week
  ];
  const b = weeklyVolume(sessions, 8, TODAY);
  const thisWeek = b[b.length - 1];
  const lastWeek = b[b.length - 2];
  assert.equal(thisWeek.reps, 150);
  assert.equal(thisWeek.sessions, 2);
  assert.equal(lastWeek.reps, 30);
  assert.equal(lastWeek.sessions, 1);
});

test('sessions older than the window are dropped', () => {
  const b = weeklyVolume([{ date: '2026-01-01', totalReps: 999 }], 8, TODAY);
  assert.equal(b.reduce((a, x) => a + x.reps, 0), 0);
});
