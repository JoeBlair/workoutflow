// Pure exercise picker — chooses the ≤5 simple exercises for today's workout.
// The format engine (formats.js) turns these into a timeline; this module only
// decides WHAT you do. No React/Supabase imports; CommonJS for `node --test`.

const { exerciseCount, workCapSeconds, maxTargetFor } = require('./formats');

const COMPLEXITY_ORDER = { low: 0, medium: 1, high: 2 };

// Bodyweight is always available; otherwise the movement's equipment category must
// be among what you selected today. Category-specific (macebell≠kettlebell).
function matchesEquipment(category, selectedEquip) {
  return category === 'bodyweight' || selectedEquip.has(category);
}

// Target + unit from the curated movement. The base comes from the progression
// engine if it has learned one for this movement (movement_progress), else the
// curated default; it's then scaled by the week's periodisation intensity.
// `cap` (seconds of work per slot, or null) trims the target so the slot fits —
// e.g. EMOM reps that leave rest in the minute, counting both sides.
function stationTarget(movement, intensity = 1, progress = null, cap = null) {
  const learned = progress && progress[movement.id] != null ? progress[movement.id] : null;
  const base = learned ?? movement.target ?? (movement.measure === 'time' ? 30 : 10);
  const unit = movement.measure === 'time' ? 'sec' : 'reps';
  const target = Math.max(1, Math.round(base * intensity));
  return { unit, target: Math.max(1, Math.min(target, maxTargetFor(movement, unit, cap))) };
}

// "Just starting" users never get high-skill moves (pull-ups, pistols, handstand
// push-ups, double unders…), in generated sessions or swaps.
function skillOk(movement, level) {
  return !(level === 'new' && movement.complexity === 'high');
}

// Can at least one rep (or a 10 s hold) of this move fit the slot?
function fitsCap(movement, cap) {
  if (cap == null) return true;
  const unit = movement.measure === 'time' ? 'sec' : 'reps';
  return maxTargetFor(movement, unit, cap) >= (unit === 'sec' ? 10 : 1);
}

// Simplest first; ties keep library order (Array.sort is stable), so picks don't shift.
const bySimplest = (a, b) => COMPLEXITY_ORDER[a.complexity] - COMPLEXITY_ORDER[b.complexity];

function pickCandidate(cands, roll) {
  if (cands.length === 0) return null;
  const limit = Math.min(cands.length, 3); // bias toward simpler moves
  return cands[roll % limit];
}

// Pick up to `count` exercises: one per top muscle-deficit group, simplest-first,
// preferring pattern variety (no three squats), matching today's equipment.
// `focusGroups` (array of muscle-group names, or null = full body) restricts the
// session to a region — an Upper day only pulls upper-body movements, etc. The
// deficit still orders selection WITHIN the region.
function pickExercises({
  gap,
  movements,
  selectedEquip,
  count,
  roll = 0,
  intensity = 1,
  progress = null,
  focusGroups = null,
  mobilityCount = 0,
  cap = null,
  level = null,
}) {
  const used = new Set();
  const usedPatterns = new Set();
  const chosen = [];

  const region = focusGroups ? new Set(focusGroups) : null;
  // Every group in the region (all groups for full body), least-trained first. Groups
  // that already met their weekly floor still count — skipping them is what used to
  // leave late-week full-body sessions empty on 5-6 day plans.
  const targets = gap
    .filter((g) => !region || region.has(g.name))
    .sort((a, b) => b.deficitToFloor - a.deficitToFloor);
  const inRegion = (mv) =>
    mv.muscles.some((mm) => mm.emphasis === 'primary' && (!region || region.has(mm.name)));
  const eligible = (mv, wantMobility) =>
    !used.has(mv.id) &&
    !mv.complexOnly &&
    !!mv.mobility === wantMobility &&
    matchesEquipment(mv.category, selectedEquip) &&
    fitsCap(mv, cap) &&
    skillOk(mv, level);

  // One pass over the target groups picking either mobility or strength movements.
  // `wantMobility` keeps mobility drills OUT of hard formats and reserves them for
  // the quality day's mobility quota.
  function pass(wantMobility, limit) {
    for (const g of targets) {
      if (chosen.length >= limit) break;
      const cands = movements
        .filter(
          (mv) =>
            eligible(mv, wantMobility) &&
            mv.muscles.some((mm) => mm.name === g.name && mm.emphasis === 'primary')
        )
        .sort(bySimplest);
      take(cands, g.name);
    }
  }

  function take(cands, groupName) {
    const fresh = cands.filter((mv) => !usedPatterns.has(mv.pattern));
    const pick = pickCandidate(fresh.length ? fresh : cands, roll);
    if (!pick) return false;
    const { unit, target } = stationTarget(pick, intensity, progress, cap);
    const primary = pick.muscles.find((mm) => mm.emphasis === 'primary' && (!region || region.has(mm.name)));
    chosen.push({ movement: pick, unit, target, targetGroup: groupName || (primary && primary.name) });
    used.add(pick.id);
    usedPatterns.add(pick.pattern);
    return true;
  }

  if (mobilityCount > 0) pass(true, Math.min(mobilityCount, count)); // quality day: a couple of mobility drills
  pass(false, count); // one strength/conditioning move per group, least-trained first
  // Still short (few groups have a move for this kit)? Fill from any remaining
  // move in the region, so the session has its full count whenever the kit allows.
  while (chosen.length < count) {
    const cands = movements.filter((mv) => eligible(mv, false) && inRegion(mv)).sort(bySimplest);
    if (!take(cands)) break;
  }
  return chosen;
}

// Swap one exercise for another that trains the same muscle group with the kit
// you have. Cycles through the candidates in simplest-first order, so tapping
// Swap repeatedly walks the options and eventually comes back round. Never
// duplicates another move already in the session. Returns the new exercises
// array, or null when there is no alternative.
function swapExercise({ exercises, index, movements, selectedEquip, intensity = 1, progress = null, format = null, phaseType = 'build', level = null }) {
  const cap = workCapSeconds(format, phaseType);
  const current = exercises[index];
  if (!current) return null;
  const group = current.targetGroup || current.movement.muscles?.find((m) => m.emphasis === 'primary')?.name;
  if (!group) return null;
  const others = new Set(exercises.filter((_, i) => i !== index).map((x) => x.movement.id));
  const wantMobility = !!current.movement.mobility;

  const cands = movements
    .filter(
      (mv) =>
        !mv.complexOnly &&
        !!mv.mobility === wantMobility &&
        matchesEquipment(mv.category, selectedEquip) &&
        fitsCap(mv, cap) &&
        (skillOk(mv, level) || mv.id === current.movement.id) &&
        mv.muscles.some((mm) => mm.name === group && mm.emphasis === 'primary') &&
        (mv.id === current.movement.id || !others.has(mv.id))
    )
    .sort((a, b) => COMPLEXITY_ORDER[a.complexity] - COMPLEXITY_ORDER[b.complexity] || String(a.id).localeCompare(String(b.id)));

  if (cands.length < 2) return null;
  const at = cands.findIndex((mv) => mv.id === current.movement.id);
  const pick = cands[(at + 1) % cands.length];
  const { unit, target } = stationTarget(pick, intensity, progress, cap);
  const next = exercises.slice();
  next[index] = { movement: pick, unit, target, targetGroup: group };
  return next;
}

// Build today's workout for an app-chosen format. Returns { format, exercises }.
// `phaseType` ('build' | 'peak' | 'deload') sets the EMOM work cap for the week.
// `level` is the onboarding fitness level ('new' | 'returning' | 'strong').
function buildWorkout({ format, gap, movements, selectedEquip, roll = 0, intensity = 1, progress = null, focusGroups = null, phaseType = 'build', level = null }) {
  const count = exerciseCount(format);
  const cap = workCapSeconds(format, phaseType);
  // Quality days blend in ~2 mobility drills; every other format stays strength-only.
  const mobilityCount = format === 'quality' ? Math.min(2, count) : 0;
  const exercises = pickExercises({ gap, movements, selectedEquip, count, roll, intensity, progress, focusGroups, mobilityCount, cap, level });
  return { format, exercises };
}

module.exports = {
  matchesEquipment,
  stationTarget,
  pickExercises,
  buildWorkout,
  swapExercise,
  skillOk,
};
