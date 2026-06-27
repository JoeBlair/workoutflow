# WorkoutFlow — v1 Spec

**Mode:** Personal now, product later. One user (you). Built so productizing needs
no re-architecture — but the *app surface stays tiny*.

## The one discipline
The schema is rich; the **app you build in v1 is four screens**. Complexes, phases,
and movement libraries are seeded via SQL, **not** built as editors. Resist every
"while I'm here, let me add a UI for…" — that's the finishing trap.

## v1 scope — IN
1. **Today** — the home screen. Shows today's suggested 20-min session (or "Rest /
   not planned"). Big **Start** button. After finishing → mark done.
2. **Equipment-for-today** — quick multi-select of what you've got handy *right now*
   (KBs, macebell, bodyweight, band). Feeds the suggester. Not a stored profile.
3. **Run session** — a timer + ordered checklist of movements (or the complex's
   chain). Tap each as done; log reps/load optionally (pool day).
4. **Streak + history** — consecutive-day streak counter + a month calendar of
   completed days. This is the motivation hook.

## v1 scope — OUT (seed via SQL or defer)
- Editors for movements / complexes / phases / formats (seed in DB).
- Phase switching UI (set active phase via SQL; one phase is fine for weeks).
- Multiple formats (default to one — Straight Sets or EMOM — per session type).
- Runs / locomotion. Social, sharing, video. Subscriptions/paywall (flag exists, off).
- Cloud sync polish, onboarding, settings beyond equipment.

---

## The suggestion engine (the core that was missing from the schema)

Input each day:
- `selectedEquipment[]` — chosen on the Today screen.
- Active `phase` → `volume_target` (high|low).
- `muscle_group_gap` view (per-user, last 7 days) → ordered by `deficit_to_floor desc`.

### Step 1 — session type
v1 default: **pool day**. User can tap "Complex day" toggle. (No auto-alternation
logic in v1 — keep it a manual choice.)

### Step 2a — POOL day selection (greedy gap-fill)
```
budgetSeconds = 20 * 60
setsPerMovement = (volume_target == 'high') ? 4 : 3
targetMuscles   = muscle_group_gap rows where deficit_to_floor > 0, ordered desc
chosen = []
for mg in targetMuscles:
    if budgetSeconds <= 0: break
    # candidate movements: primary-emphasis on mg AND runnable with selectedEquipment
    cand = movements where (mg is primary) and matchesEquipment(movement, selectedEquipment)
           and not complex_only
           order by complexity asc        # simpler first for a 20-min daily
    pick first cand not already chosen
    if none: continue
    cost = setsPerMovement * movement.est_seconds_per_set
    if cost > budgetSeconds and chosen not empty: continue   # don't blow the budget
    chosen.push({movement, sets: setsPerMovement})
    budgetSeconds -= cost
    # respect per_session_cap: stop crediting an mg once it hits its cap
return chosen   # typically 4–6 movements for 20 min
```

### Step 2b — COMPLEX day selection
```
# pick one complex that (a) runs on selectedEquipment and
# (b) whose credited muscle groups overlap the biggest current gaps
candidates = complexes runnable with selectedEquipment
score(complex) = sum over complex_muscle_groups of max(deficit_to_floor, 0)
return argmax(score)        # tie-break: lowest total complexity
```

### Equipment matching (`matchesEquipment`)
Because the movement library is global but equipment is per-user, **don't** rely on
the `movement_equipment` join long-term. Match by capability:
- tag each movement with the `load_type` it needs (bodyweight / fixed / accommodating)
  and `movement_pattern`; a movement is runnable if the user selected ≥1 equipment of
  a compatible load_type. (v1 can start with the explicit join and migrate to this.)

---

## Motivation / streak (no schema change needed)
- A `workout_sessions` row with `completed_at` set = "done that day".
- **Streak** = count of consecutive dates (ending today or yesterday) with a completed
  session. Compute client-side from the last ~60 sessions, or add a SQL view later.
- Surface: big number on Today ("🔥 6 day streak"), calendar dots on History.

## Seed data needed before first run
- `muscle_groups` (9 rows, targets already defaulted).
- `formats` (2–3 rows).
- `movements` + `movement_muscle_groups` — **seed from
  `Archived/WorkoutGenerator/data/Exercises.csv`** (1,256 rows), filtered to
  bodyweight + KB/macebell-compatible, mapped to our 9 muscle groups & 7 patterns.
- A handful of `complexes` (e.g. Armor Building Complex) + their movements/muscles.
- One `phases` row, `is_active = true`.

## Stack decision
Expo / React Native (matches FamilyFlow), Supabase (you designed in its dialect;
auth kept for product-later). Single user = you for now.
