// Pure progression engine. After a session, RPE (how hard it felt) + actual reps
// vs. the prescribed target nudge the movement's BASE target up or down, so the
// app gets harder as you get fitter (and backs off when you're cooked) — without
// ever tracking weight. No React/DB imports; CommonJS for `node --test`.

const REP_MIN = 1;
const REP_MAX = 60;
const TIME_MIN = 10;
const TIME_MAX = 120;

// How big a single nudge is: 5s for holds, ~10% (min 1) of reps.
function step(current, measure = 'reps') {
  return measure === 'time' ? 5 : Math.max(1, Math.round(current * 0.1));
}

function clamp(v, measure = 'reps') {
  const lo = measure === 'time' ? TIME_MIN : REP_MIN;
  const hi = measure === 'time' ? TIME_MAX : REP_MAX;
  return Math.min(hi, Math.max(lo, Math.round(v)));
}

// The next target for one movement.
//  - rpe ≤ 4  → too easy, push up;  rpe ≥ 9 → too hard, back off.
//  - beat the target every round (avg strictly above) at a sane effort → push up.
//  - badly missed it (avg < 80% of target) → back off.
//  - otherwise hold steady.
function nextTarget({ current, performed = [], rpe = null, measure = 'reps' }) {
  const s = step(current, measure);
  let t = current;

  if (rpe != null) {
    if (rpe <= 4) t += s;
    else if (rpe >= 9) t -= s;
  }

  const done = performed.filter((n) => typeof n === 'number' && !Number.isNaN(n));
  if (done.length) {
    const avg = done.reduce((a, b) => a + b, 0) / done.length;
    if (avg > current && (rpe == null || rpe <= 7)) t = Math.max(t, current + s);
    else if (avg < current * 0.8) t = Math.min(t, current - s);
  }

  return clamp(t, measure);
}

module.exports = { nextTarget, step, clamp, REP_MIN, REP_MAX, TIME_MIN, TIME_MAX };
