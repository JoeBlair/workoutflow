// Pure date helpers for the streak + history calendar. No imports.
// CommonJS (see suggest.js) so it runs under plain `node --test`.

// Local YYYY-MM-DD key (avoids UTC off-by-one from toISOString()).
function dayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// Set of day keys that have a completed session.
function completedDayKeys(sessions) {
  const keys = new Set();
  for (const s of sessions) {
    if (s.completedAt) keys.add(s.date); // workout_sessions.date is already YYYY-MM-DD
  }
  return keys;
}

// Consecutive-day streak ending today (or yesterday — today not done yet still
// counts the run up to yesterday). Returns an integer.
function computeStreak(sessions, today = new Date()) {
  const done = completedDayKeys(sessions);
  if (done.size === 0) return 0;

  // Start from today; if today isn't done, start from yesterday so an active
  // streak isn't shown as broken before you've worked out today.
  const cursor = new Date(today);
  if (!done.has(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);

  let streak = 0;
  while (done.has(dayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

module.exports = { dayKey, completedDayKeys, computeStreak };
