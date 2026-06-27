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


def build():
    movements = []
    for mv in LIBRARY:
        muscles = [{"name": mv["primary"], "emphasis": "primary"}]
        if mv["secondary"]:
            muscles.append({"name": mv["secondary"], "emphasis": "secondary"})
        movements.append(
            {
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
                "seconds": mv["target"] if mv["measure"] == "time" else 40,
                "muscles": muscles,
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

    circuit = [x for x in movements if not x["complexOnly"]]
    print(f"Wrote {JS_OUT_PATH}")
    print(f"  movements: {len(movements)} ({len(circuit)} circuit + {len(movements) - len(circuit)} complex-only)")
    print(f"  muscle_groups: {len(MUSCLE_GROUPS)}  formats: {len(FORMATS)}  complexes: {len(COMPLEXES)}")


if __name__ == "__main__":
    build()
