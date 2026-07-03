# Content you can add over time

Fill these JSON files as you transcribe your workouts (from images, etc.). When you've
added some, tell Claude and they'll wire them into `build_seed.py` → regenerate the seed →
the app picks them up. **Do not edit `src/db/seedData.js` directly — it's generated.**

Three files:
- `complexes.json` — named kettlebell/dumbbell complexes (ABC, RBC, …)
- `workouts.json` — named CrossFit-style workouts (Cindy, …)
- `movements_extra.json` — ONLY new movements not already in the library

---

## How muscle groups & movements relate (read this once)

- **Muscle groups: you never change these.** There are 9 fixed groups and they cover
  everything: `quads, hamstrings, glutes, back, shoulders, chest, core, grip, calves`.
- **Movements carry the muscles.** Each movement maps to ONE primary muscle (+ optional
  secondary). That mapping lives on the movement — set once, reused everywhere.
- **Workouts/complexes just reference movements by name.** They do NOT carry muscles.
  Because the movements they use already know their muscles, muscle credit + weekly
  balance flow automatically. So:
  - Workout uses a movement already in the library → **nothing else to do.**
  - Workout uses a movement we DON'T have yet → **add it to `movements_extra.json`**
    (that's the only place you define its muscles). Claude will tell you which names are
    missing when wiring, so you don't have to guess upfront — just leave unknown ones and
    we'll catch them.

## Reference values (use these exact strings)

- **equipment:** `bodyweight, kettlebell, dumbbell, sandbag, band, pullup_bar, skipping_rope`
- **pattern:** `squat, hinge, lunge, press, pull, core, calf, carry, full`
- **measure:** `reps` (target = number of reps) or `time` (target = seconds)
- **muscle (primary/secondary):** one of the 9 groups above
- **mobility:** add `"mobility": true` to a movement that's a mobility / range-of-motion
  drill (e.g. Deep Squat Hold, Cossack Squat). The "quality" workout format mixes in 1–2
  of these (region-matched) alongside controlled strength, for a restorative session.
- **format (workouts):** `amrap, emom, tabata, for_time`
- Reps in a workout/complex are PER MOVEMENT and override the movement's default.
- **Two rep styles for workouts:**
  - **Fixed / chipper** (e.g. Prison Mike): each movement has its own `reps`; do them in
    the listed order. The user sees each step's reps and ticks down the list.
  - **Ladder** (e.g. Atomic Ladder): add `"rep_scheme": "ladder"` + a `"ladder"` array
    (e.g. `[1,2,3,...,10]`) and list movements by **name only — no `reps`**. Round N shows
    N reps of each movement; the total per movement (sum of the ladder) is derived
    automatically for volume/history. The user sees the *current round's* reps, never the total.
  - **Rounds for time** (e.g. Burpee Burnout): add `"rounds": N` and give each movement its
    fixed `reps`. The list repeats N times; total per movement = reps × rounds (derived).
    The user sees the round counter (Round 1/N) + each movement's reps.
- **Equipment variants:** if a workout swaps a movement when you have kit, add a
  `"substitutions"` array (e.g. Shuttle Sprints swaps reverse lunges → goblet lunges with a
  KB/DB): `{ "when_equipment": ["kettlebell","dumbbell"], "replace": "<move>", "with": "<move>" }`.
- **EMOM styles** (`format: "emom"`, `emom_minutes: N`): `rep_scheme: "emom_circuit"` =
  do ALL listed movements every minute; `rep_scheme: "emom_rotating"` = one movement per
  minute, cycling the list (a "rest" minute is implied if the cycle includes one).
- **Buy-in each round** (`buy_in_each_round: { name, reps }`): a movement done before
  every round/rung (e.g. Core Ladder = 20 mountain climbers before each ladder step).
- **Death by** (`rep_scheme: "death_by"`): start at the listed `reps`, add
  `"increment_per_min": N` each minute until you can't finish in the minute. Go as far as
  possible (no cap on rounds, just the time cap).
- Tip: match existing library names exactly (e.g. CrossFit "Air Squat" → use the library's
  "Bodyweight Squat"). Ask Claude for the current movement list if unsure.
