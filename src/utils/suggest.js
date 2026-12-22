// Pure exercise picker — chooses the ≤5 simple exercises for today's workout.
// The format engine (formats.js) turns these into a timeline; this module only
// decides WHAT you do. No React/Supabase imports; CommonJS for `node --test`.

const { exerciseCount } = require('./formats');

const COMPLEXITY_ORDER = { low: 0, medium: 1, high: 2 };

// Bodyweight is always available; otherwise the movement's equipment category must
// be among what you selected today. Category-specific (macebell≠kettlebell).
function matchesEquipment(category, selectedEquip) {
  return category === 'bodyweight' || selectedEquip.has(category);
}

// Target + unit from the curated movement. The base comes from the progression
// engine if it has learned one for this movement (movement_progress), else the
// curated default; it's then scaled by the week's periodisation intensity.
function stationTarget(movement, intensity = 1, progress = null) {
  const learned = progress && progress[movement.id] != null ? progress[movement.id] : null;
  const base = learned ?? movement.target ?? (movement.measure === 'time' ? 30 : 10);
  return {
    unit: movement.measure === 'time' ? 'sec' : 'reps',
    target: Math.max(1, Math.round(base * intensity)),
  };
}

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
}) {
  const used = new Set();
  const usedPatterns = new Set();
  const chosen = [];

  const region = focusGroups ? new Set(focusGroups) : null;
  // Full body: deficit-driven (only groups below their floor). Focus day: every
  // group in the region, deficit-ordered, so it always fills from that region.
  const targets = gap
    .filter((g) => (region ? region.has(g.name) : g.deficitToFloor > 0))
    .sort((a, b) => b.deficitToFloor - a.deficitToFloor);

  // One pass over the target groups picking either mobility or strength movements.
  // `wantMobility` keeps mobility drills OUT of hard formats and reserves them for
  // the quality day's mobility quota.
  function pass(wantMobility, limit) {
    for (const g of targets) {
      if (chosen.length >= limit) break;
      const cands = movements
        .filter(
          (mv) =>
            !used.has(mv.id) &&
            !mv.complexOnly &&
            !!mv.mobility === wantMobility &&
            matchesEquipment(mv.category, selectedEquip) &&
            mv.muscles.some((mm) => mm.name === g.name && mm.emphasis === 'primary')
        )
        .sort((a, b) => COMPLEXITY_ORDER[a.complexity] - COMPLEXITY_ORDER[b.complexity]);

      const fresh = cands.filter((mv) => !usedPatterns.has(mv.pattern));
      const pick = pickCandidate(fresh.length ? fresh : cands, roll);
      if (!pick) continue;
      const { unit, target } = stationTarget(pick, intensity, progress);
      chosen.push({ movement: pick, unit, target, targetGroup: g.name });
      used.add(pick.id);
      usedPatterns.add(pick.pattern);
    }
  }

  if (mobilityCount > 0) pass(true, Math.min(mobilityCount, count)); // quality day: a couple of mobility drills
  pass(false, count); // fill the rest with strength/conditioning movements
  return chosen;
}

// Swap one exercise for another that trains the same muscle group with the kit
// you have. Cycles through the candidates in simplest-first order, so tapping
// Swap repeatedly walks the options and eventually comes back round. Never
// duplicates another move already in the session. Returns the new exercises
// array, or null when there is no alternative.
function swapExercise({ exercises, index, movements, selectedEquip, intensity = 1, progress = null }) {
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
        mv.muscles.some((mm) => mm.name === group && mm.emphasis === 'primary') &&
        (mv.id === current.movement.id || !others.has(mv.id))
    )
    .sort((a, b) => COMPLEXITY_ORDER[a.complexity] - COMPLEXITY_ORDER[b.complexity] || String(a.id).localeCompare(String(b.id)));

  if (cands.length < 2) return null;
  const at = cands.findIndex((mv) => mv.id === current.movement.id);
  const pick = cands[(at + 1) % cands.length];
  const { unit, target } = stationTarget(pick, intensity, progress);
  const next = exercises.slice();
  next[index] = { movement: pick, unit, target, targetGroup: group };
  return next;
}

// Build today's workout for an app-chosen format. Returns { format, exercises }.
function buildWorkout({ format, gap, movements, selectedEquip, roll = 0, intensity = 1, progress = null, focusGroups = null }) {
  const count = exerciseCount(format);
  // Quality days blend in ~2 mobility drills; every other format stays strength-only.
  const mobilityCount = format === 'quality' ? Math.min(2, count) : 0;
  const exercises = pickExercises({ gap, movements, selectedEquip, count, roll, intensity, progress, focusGroups, mobilityCount });
  return { format, exercises };
}

module.exports = {
  matchesEquipment,
  stationTarget,
  pickExercises,
  buildWorkout,
  swapExercise,
};
