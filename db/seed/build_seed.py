#!/usr/bin/env python3
"""
build_seed.py — generate src/db/seedData.js from a CURATED movement library.

This NO LONGER derives movements from Archived/WorkoutGenerator/data/Exercises.csv:
that produced obscure, advanced movements ("Single Arm Kettlebell Bottoms Up Front
Rack Contralateral Bulgarian Split Squat") and lopsided coverage. Instead the library
below is hand-curated for clean names, balanced coverage (every muscle group has a
bodyweight + kettlebell option, plus band/macebell where natural), sensible per-move
targets, and a one-line cue.

Emits the local-first seed only (src/db/seedData.js, consumed by expo-sqlite). The
old Postgres seed.sql path is retired (local-first build).

Run:  python3 db/seed/build_seed.py
"""
import json
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
JS_OUT_PATH = os.path.join(HERE, "..", "..", "src", "db", "seedData.js")

# ---- muscle groups (name, weekly floor, per-session cap) ----
MUSCLE_GROUPS = [
    ("quads", 10, 6),
    ("hamstrings", 10, 6),
    ("glutes", 10, 6),
    ("back", 10, 6),
    ("shoulders", 10, 6),
    ("chest", 10, 6),
    ("core", 10, 6),
    ("grip", 6, 4),
    ("calves", 6, 4),
]

FORMATS = [
    ("AMRAP", "rounds_completed", 20),
    ("EMOM", "reps_total", 20),
    ("TABATA", "reps_total", 20),
]


def load_type(cat):
    if cat in ("bodyweight", "pullup_bar", "skipping_rope"):
        return "bodyweight"  # no external load to track
    if cat == "band":
        return "accommodating"
    return "fixed"  # kettlebell, dumbbell, sandbag


# Curated library. Each: name, category, pattern, primary, secondary, measure,
# target, complexity, unilateral, cue. (secondary may be None.)
# measure 'reps' → target is reps; 'time' → target is seconds.
def m(name, category, pattern, primary, secondary, measure, target, complexity, unilateral, cue, complex_only=False):
    return {
        "name": name,
        "category": category,
        "pattern": pattern,
        "primary": primary,
        "secondary": secondary,
        "measure": measure,
        "target": target,
        "complexity": complexity,
        "unilateral": unilateral,
        "cue": cue,
        "complex_only": complex_only,
    }


LIBRARY = [
    # ================= BODYWEIGHT (always available) =================
    m("Bodyweight Squat", "bodyweight", "squat", "quads", "glutes", "reps", 20, "low", False,
      "Sit back and down, chest tall, knees track toes."),
    m("Jump Squat", "bodyweight", "squat", "quads", "glutes", "reps", 15, "medium", False,
      "Squat then explode up, land soft and quiet."),
    m("Reverse Lunge", "bodyweight", "lunge", "quads", "glutes", "reps", 10, "low", True,
      "Step back, drop the back knee, drive through the front heel."),
    m("Glute Bridge", "bodyweight", "hinge", "glutes", "hamstrings", "reps", 20, "low", False,
      "Drive hips up, squeeze the glutes hard at the top."),
    m("Single-Leg RDL", "bodyweight", "hinge", "hamstrings", "glutes", "reps", 10, "medium", True,
      "Hinge over one leg, back flat, return with control."),
    m("Push-Up", "bodyweight", "press", "chest", "shoulders", "reps", 12, "low", False,
      "Body in a straight line, chest to the floor, press up."),
    m("Pike Push-Up", "bodyweight", "press", "shoulders", "chest", "reps", 10, "medium", False,
      "Hips high, lower the crown of your head, press up."),
    m("Superman", "bodyweight", "pull", "back", "glutes", "time", 30, "low", False,
      "Lift chest and legs, hold, squeeze the back."),
    m("Plank", "bodyweight", "core", "core", None, "time", 40, "low", False,
      "Forearms down, glutes tight, hips don't sag."),
    m("Hollow Hold", "bodyweight", "core", "core", None, "time", 30, "medium", False,
      "Low back pinned, arms and legs off the floor."),
    m("Side Plank", "bodyweight", "core", "core", None, "time", 30, "low", True,
      "Stack the hips, lift them high, straight line."),
    m("Mountain Climbers", "bodyweight", "core", "core", "shoulders", "time", 30, "low", False,
      "Hips low, drive the knees in fast."),
    m("Burpees", "bodyweight", "full", "quads", "chest", "reps", 10, "medium", False,
      "Down, jump back, push-up, jump the feet in, jump up."),
    m("Standing Calf Raise", "bodyweight", "calf", "calves", None, "reps", 20, "low", False,
      "Rise onto the balls of your feet, pause, lower slow."),
    # ================= KETTLEBELL =================
    m("KB Swing", "kettlebell", "hinge", "glutes", "hamstrings", "reps", 20, "low", False,
      "Snap the hips, the bell floats — arms stay relaxed."),
    m("Goblet Squat", "kettlebell", "squat", "quads", "glutes", "reps", 15, "low", False,
      "Bell at the chest, sit between the knees, chest tall."),
    m("KB Romanian Deadlift", "kettlebell", "hinge", "hamstrings", "glutes", "reps", 12, "low", False,
      "Push the hips back, flat back, stand tall."),
    m("KB Goblet Lunge", "kettlebell", "lunge", "quads", "glutes", "reps", 8, "medium", True,
      "Bell at the chest, step back and down, drive up."),
    m("KB Overhead Press", "kettlebell", "press", "shoulders", "core", "reps", 8, "medium", True,
      "Bell in the rack, press straight overhead, ribs down."),
    m("KB Row", "kettlebell", "pull", "back", "grip", "reps", 10, "low", True,
      "Hinge flat, pull the bell to the hip, elbow back."),
    m("KB Floor Press", "kettlebell", "press", "chest", "shoulders", "reps", 10, "low", True,
      "On your back, press the bell up, pause at the floor."),
    m("KB Thruster", "kettlebell", "press", "shoulders", "quads", "reps", 10, "medium", False,
      "Squat, then drive up and press out of the bottom."),
    m("KB Snatch", "kettlebell", "press", "shoulders", "glutes", "reps", 6, "high", True,
      "Hike, pull high, punch the hand through overhead."),
    m("KB Halo", "kettlebell", "core", "core", "shoulders", "reps", 10, "low", False,
      "Circle the bell around the head, tight midsection."),
    m("KB Farmer Carry", "kettlebell", "carry", "grip", "core", "time", 40, "low", False,
      "Two bells, walk tall, crush the handles."),
    m("KB Suitcase Carry", "kettlebell", "carry", "core", "grip", "time", 30, "low", True,
      "One bell at your side, walk tall, don't lean."),
    # ================= DUMBBELL =================
    m("DB Goblet Squat", "dumbbell", "squat", "quads", "glutes", "reps", 15, "low", False,
      "Hold a dumbbell at the chest, squat and stand."),
    m("DB Romanian Deadlift", "dumbbell", "hinge", "hamstrings", "glutes", "reps", 12, "low", False,
      "Hips back, dumbbells track the legs, flat back."),
    m("DB Bent-Over Row", "dumbbell", "pull", "back", "grip", "reps", 10, "low", False,
      "Hinge, row both dumbbells to the hips."),
    m("DB Overhead Press", "dumbbell", "press", "shoulders", "core", "reps", 10, "low", False,
      "Press both dumbbells overhead, ribs down."),
    m("DB Floor Press", "dumbbell", "press", "chest", "shoulders", "reps", 12, "low", False,
      "On your back, press both up, pause at the floor."),
    m("DB Reverse Lunge", "dumbbell", "lunge", "quads", "glutes", "reps", 10, "low", True,
      "Dumbbells at the sides, step back into a lunge."),
    m("DB Calf Raise", "dumbbell", "calf", "calves", None, "reps", 15, "low", False,
      "Dumbbells in hand, rise high onto the toes."),
    # ================= SANDBAG =================
    m("Sandbag Squat", "sandbag", "squat", "quads", "glutes", "reps", 12, "low", False,
      "Bag on the chest or shoulders, squat down and up."),
    m("Sandbag Clean", "sandbag", "hinge", "glutes", "shoulders", "reps", 8, "medium", False,
      "Hinge, pull the bag up to the chest, stand tall."),
    m("Sandbag Shoulder", "sandbag", "hinge", "shoulders", "glutes", "reps", 8, "medium", True,
      "Lift the bag onto one shoulder, alternate sides."),
    m("Sandbag Good Morning", "sandbag", "hinge", "hamstrings", "glutes", "reps", 12, "low", False,
      "Bag on the back, hinge forward with a flat back."),
    m("Sandbag Reverse Lunge", "sandbag", "lunge", "quads", "glutes", "reps", 8, "medium", True,
      "Bag on the shoulders, step back and down."),
    m("Sandbag Bear-Hug Carry", "sandbag", "carry", "core", "grip", "time", 40, "low", False,
      "Hug the bag tight to the chest, walk tall."),
    # ================= BAND =================
    m("Band Row", "band", "pull", "back", "shoulders", "reps", 15, "low", False,
      "Anchor in front, pull elbows back, squeeze the blades."),
    m("Band Pull-Apart", "band", "pull", "back", "shoulders", "reps", 15, "low", False,
      "Arms straight, pull the band apart across the chest."),
    m("Band Overhead Press", "band", "press", "shoulders", None, "reps", 15, "low", False,
      "Stand on the band, press the handles overhead."),
    m("Band Chest Press", "band", "press", "chest", "shoulders", "reps", 15, "low", False,
      "Band behind you, press the handles together up front."),
    m("Band Lateral Walk", "band", "lunge", "glutes", None, "time", 40, "low", False,
      "Band above the knees, stay low, step side to side."),
    m("Band Leg Curl", "band", "hinge", "hamstrings", None, "reps", 15, "low", False,
      "Anchor at the heel, curl toward the glute."),
    # ================= PULL-UP BAR =================
    m("Pull-Up", "pullup_bar", "pull", "back", "grip", "reps", 6, "high", False,
      "Pull the chin over the bar, lower with control."),
    m("Chin-Up", "pullup_bar", "pull", "back", "grip", "reps", 6, "medium", False,
      "Palms toward you, pull up, control the way down."),
    m("Hanging Knee Raise", "pullup_bar", "core", "core", "grip", "reps", 12, "medium", False,
      "Hang still, draw the knees up to the chest."),
    m("Dead Hang", "pullup_bar", "carry", "grip", "back", "time", 30, "low", False,
      "Hang from the bar, shoulders active, breathe."),
    # ================= SKIPPING ROPE =================
    m("Skipping", "skipping_rope", "conditioning", "calves", "core", "time", 40, "low", False,
      "Light bounces on the balls of the feet, wrists turn the rope."),
    m("Double Unders", "skipping_rope", "conditioning", "calves", "core", "time", 30, "high", False,
      "Two rope passes per jump — jump a little higher, fast wrists."),
]

# v2 has no "complex day" — the AMRAP/EMOM/TABATA formats replace it.
COMPLEXES = []

# User-editable content (transcribed workouts + extra movements), see db/seed/content/.
CONTENT_DIR = os.path.join(HERE, "content")


# Permanent exercise IDs. A slug is derived from the name ONCE and must never
# change afterwards: the on-device database matches library rows to existing ones
# by slug, so history keeps pointing at the same exercise. If you rename an
# exercise, pin its old slug here: {"New Name": "old-slug"}.
SLUG_OVERRIDES = {}


# Estimated seconds per rep at a steady, controlled pace (per side for unilateral
# moves). Used to keep timed slots doable: reps × seconds-per-rep × sides must fit
# the slot (e.g. EMOM work ≤ 40 s). ESTIMATES — have a coach check before v1.1.
# Timed moves (measure "time") don't need one. Every rep-based move must have one.
SECONDS_PER_REP = {
    "Bodyweight Squat": 2.5, "Jump Squat": 2.5, "Reverse Lunge": 2.5, "Glute Bridge": 2.5,
    "Single-Leg RDL": 3, "Push-Up": 2.5, "Pike Push-Up": 3, "Burpees": 4.5,
    "Standing Calf Raise": 1.5, "KB Swing": 2, "Goblet Squat": 3, "KB Romanian Deadlift": 3,
    "KB Goblet Lunge": 3, "KB Overhead Press": 2.5, "KB Row": 2.5, "KB Floor Press": 2.5,
    "KB Thruster": 3, "KB Snatch": 2.5, "KB Halo": 3, "DB Goblet Squat": 3,
    "DB Romanian Deadlift": 3, "DB Bent-Over Row": 2.5, "DB Overhead Press": 2.5,
    "DB Floor Press": 2.5, "DB Reverse Lunge": 3, "DB Calf Raise": 1.5, "Sandbag Squat": 3,
    "Sandbag Clean": 3.5, "Sandbag Shoulder": 4, "Sandbag Good Morning": 3,
    "Sandbag Reverse Lunge": 3, "Band Row": 2, "Band Pull-Apart": 2, "Band Overhead Press": 2,
    "Band Chest Press": 2, "Band Leg Curl": 2, "Pull-Up": 3.5, "Chin-Up": 3.5,
    "Hanging Knee Raise": 2.5, "Double Clean": 3, "Double Press": 3, "Double Front Squat": 3,
    "Jumping Lunge": 1.5, "Prison Burpee": 5, "Atomic Sit-Up": 3, "V-Up": 2.5,
    "Hand-Release Push-Up": 3.5, "Shuttle Run": 8, "Cossack Squat": 3.5, "90/90 Hip Switch": 3,
    "World's Greatest Stretch": 6, "Ankle Rocks": 2, "Scapular Push-Up": 2, "Wall Slides": 3,
    "Thoracic Rotation": 3, "Cat-Cow": 4, "Dead Bug": 3, "Bird Dog": 4, "Hollow Rock": 1.5,
    "Arch Rock": 1.5, "Sit-Up": 2.5, "Russian Twist": 1.5, "Burpee Tuck Jump": 5,
    "Pistol Squat": 4, "Handstand Push-Up": 4, "1.5 Squat": 4.5, "Jumping Jack": 1,
    "Bulgarian Split Squat": 3.5, "Pike Raise": 3, "Skater Squat": 3.5, "Wall Climb": 10,
}


def slugify(name):
    s = name.lower().replace("&", "and").replace("'", "")
    return re.sub(r"[^a-z0-9]+", "-", s).strip("-")


def load_content(name):
    p = os.path.join(CONTENT_DIR, name)
    if not os.path.exists(p):
        return []
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def extra_to_raw(e):
    # movements_extra.json uses `equipment`; the library uses `category`.
    return {
        "name": e["name"],
        "category": e.get("equipment", "bodyweight"),
        "pattern": e.get("pattern", "full"),
        "primary": e["primary"],
        "secondary": e.get("secondary"),
        "measure": e.get("measure", "reps"),
        "target": e.get("target", 10),
        "complexity": e.get("complexity", "medium"),
        "unilateral": e.get("unilateral", False),
        "cue": e.get("cue", ""),
        "complex_only": False,
        "mobility": e.get("mobility", False),
        "slug": e.get("slug"),
        "seconds_per_rep": e.get("seconds_per_rep"),
    }


def build():
    # Library + user-added movements (deduped by name).
    raw = list(LIBRARY)
    seen = {mv["name"] for mv in raw}
    for e in load_content("movements_extra.json"):
        if e["name"] in seen:
            continue
        raw.append(extra_to_raw(e))
        seen.add(e["name"])

    movements = []
    for mv in raw:
        muscles = [{"name": mv["primary"], "emphasis": "primary"}]
        if mv["secondary"]:
            muscles.append({"name": mv["secondary"], "emphasis": "secondary"})
        movements.append(
            {
                "slug": mv.get("slug") or SLUG_OVERRIDES.get(mv["name"]) or slugify(mv["name"]),
                "name": mv["name"],
                "pattern": mv["pattern"],
                "category": mv["category"],
                "loadType": load_type(mv["category"]),
                "measure": mv["measure"],
                "target": mv["target"],
                "cue": mv["cue"],
                "complexity": mv["complexity"],
                "unilateral": mv["unilateral"],
                "complexOnly": mv["complex_only"],
                "mobility": mv.get("mobility", False),
                "seconds": mv["target"] if mv["measure"] == "time" else 40,
                "secondsPerRep": None if mv["measure"] == "time" else (mv.get("seconds_per_rep") or SECONDS_PER_REP.get(mv["name"])),
                "muscles": muscles,
            }
        )

    missing_spr = [mv["name"] for mv in movements if mv["measure"] != "time" and not mv["secondsPerRep"]]
    if missing_spr:
        raise SystemExit(f"Rep-based exercises without SECONDS_PER_REP: {missing_spr}")

    slugs = [mv["slug"] for mv in movements]
    dupes = {x for x in slugs if slugs.count(x) > 1}
    if dupes:
        raise SystemExit(f"Duplicate exercise slugs: {sorted(dupes)}")

    move_names = {mv["name"] for mv in movements}

    # Named workouts (the curated library the user can browse + do).
    workouts = []
    missing = set()

    def check(nm):
        if nm and nm not in move_names:
            missing.add(nm)

    for w in load_content("workouts.json"):
        wm = []
        for mvt in w.get("movements", []):
            check(mvt["name"])
            wm.append({"name": mvt["name"], "reps": mvt.get("reps"), "incrementPerMin": mvt.get("increment_per_min")})
        buy = w.get("buy_in_each_round")
        if buy:
            check(buy["name"])
        for s in w.get("substitutions", []):
            check(s.get("replace"))
            check(s.get("with"))
        workouts.append(
            {
                "name": w["name"],
                "format": w["format"],
                "scheme": w.get("scheme", ""),
                "capMinutes": w.get("cap_minutes"),
                "rounds": w.get("rounds"),
                "repScheme": w.get("rep_scheme"),
                "ladder": w.get("ladder"),
                "emomMinutes": w.get("emom_minutes"),
                "equipment": w.get("equipment", []),
                "buyIn": ({"name": buy["name"], "reps": buy.get("reps")} if buy else None),
                "substitutions": [
                    {"whenEquipment": s.get("when_equipment", []), "replace": s.get("replace"), "with": s.get("with")}
                    for s in w.get("substitutions", [])
                ],
                "movements": wm,
            }
        )

    data = {
        "muscleGroups": [
            {"name": n, "targetMin": mn, "cap": cap} for (n, mn, cap) in MUSCLE_GROUPS
        ],
        "formats": [
            {"name": n, "scoringType": st, "defaultDuration": d} for (n, st, d) in FORMATS
        ],
        "movements": movements,
        "workouts": workouts,
        "complexes": [
            {
                "name": n,
                "description": d,
                "setsEquivalent": se,
                "movements": [{"name": mn, "sequence": seq, "reps": reps} for (mn, seq, reps) in movs],
                "muscles": [{"name": g, "emphasis": e} for (g, e) in muscles],
            }
            for (n, d, se, movs, muscles) in COMPLEXES
        ],
    }

    js = (
        "// GENERATED by db/seed/build_seed.py — do not edit.\n"
        "// Curated local-first seed for the expo-sqlite database.\n"
        "module.exports = " + json.dumps(data, indent=2) + ";\n"
    )
    os.makedirs(os.path.dirname(JS_OUT_PATH), exist_ok=True)
    with open(JS_OUT_PATH, "w", encoding="utf-8") as f:
        f.write(js)

    mob = [x for x in movements if x["mobility"]]
    print(f"Wrote {JS_OUT_PATH}")
    print(f"  movements: {len(movements)} ({len(mob)} mobility)")
    print(f"  workouts: {len(workouts)}  muscle_groups: {len(MUSCLE_GROUPS)}  complexes: {len(COMPLEXES)}")
    if missing:
        print(f"  ⚠ WORKOUT MOVEMENTS NOT IN LIBRARY ({len(missing)}): {sorted(missing)}")
    else:
        print("  ✓ all workout movements resolve to the library")


if __name__ == "__main__":
    build()
