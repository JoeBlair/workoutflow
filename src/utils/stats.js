// Pure stats helpers for the progress views. No React/DB; CommonJS for node:test.
const { mondayOf } = require('./schedule');

function ymd(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Bucket completed workouts into the last `weeks` Mon-first weeks (oldest→newest).
// Each bucket: { weekStart, key, reps, sessions }. Sessions = [{ date, totalReps }].
function weeklyVolume(sessions, weeks = 8, today = new Date()) {
  const thisMon = mondayOf(today);
  const buckets = [];
  for (let i = weeks - 1; i >= 0; i--) {
    const start = new Date(thisMon);
    start.setDate(start.getDate() - i * 7);
    buckets.push({ weekStart: start, key: ymd(start), reps: 0, sessions: 0 });
  }
  const idx = new Map(buckets.map((b, i) => [b.key, i]));
  for (const s of sessions || []) {
    const key = ymd(mondayOf(new Date(s.date)));
    if (idx.has(key)) {
      const b = buckets[idx.get(key)];
      b.reps += s.totalReps || 0;
      b.sessions += 1;
    }
  }
  return buckets;
}

module.exports = { weeklyVolume, ymd };
