import { getDb, initDb } from '../db/sqlite';
import { dayKey } from '../utils/streak';
import { nextTarget } from '../utils/progression';

// Local-first data layer over expo-sqlite. Single user, no auth, no network.

export { initDb };

// ───────────────── per-user defaults (created on first launch) ─────────────────
// Bodyweight is NOT equipment — it's always available, so it's never listed here.
// v2: no weights tracked. One row per equipment category. name, load_type, category.
const DEFAULT_EQUIPMENT = [
  ['Kettlebell', 'fixed', 'kettlebell', 1, null],
  ['Dumbbell', 'fixed', 'dumbbell', 1, null],
  ['Sandbag', 'fixed', 'sandbag', 1, null],
  ['Resistance Band', 'accommodating', 'band', 1, null],
  ['Pull-up Bar', 'bodyweight', 'pullup_bar', 1, null],
  ['Skipping Rope', 'bodyweight', 'skipping_rope', 1, null],
];

// ───────────────────────── profile / goal ─────────────────────────
function parseOwned(raw) {
  if (!raw) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

export async function getProfile() {
  const db = await getDb();
  const r = await db.getFirstAsync(
    'SELECT goal, start_date, fitness_level, owned_equipment FROM profile WHERE id = 1'
  );
  return r
    ? {
        goal: r.goal,
        startDate: r.start_date,
        fitnessLevel: r.fitness_level || null,
        ownedEquipment: parseOwned(r.owned_equipment),
      }
    : null;
}

export async function setGoal(goal) {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO profile (id, goal, start_date) VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET goal = excluded.goal,
       start_date = COALESCE(profile.start_date, excluded.start_date)`,
    goal,
    dayKey(new Date())
  );
}

// Save the full onboarding profile (or any subset of fields). COALESCE keeps any
// field left undefined, and never clobbers the original plan start_date.
export async function saveProfile({ goal, fitnessLevel, ownedEquipment }) {
  const db = await getDb();
  await db.runAsync(
    `INSERT INTO profile (id, goal, start_date, fitness_level, owned_equipment)
     VALUES (1, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       goal = COALESCE(excluded.goal, profile.goal),
       fitness_level = COALESCE(excluded.fitness_level, profile.fitness_level),
       owned_equipment = COALESCE(excluded.owned_equipment, profile.owned_equipment),
       start_date = COALESCE(profile.start_date, excluded.start_date)`,
    goal ?? null,
    dayKey(new Date()),
    fitnessLevel ?? null,
    ownedEquipment ? JSON.stringify(ownedEquipment) : null
  );
}

export async function ensureBootstrap() {
  const db = await getDb();
  const eq = await db.getFirstAsync('SELECT id FROM equipment LIMIT 1');
  if (!eq) {
    for (const [name, loadType, category, qty, kg] of DEFAULT_EQUIPMENT) {
      await db.runAsync(
        'INSERT INTO equipment (name, load_type, category, quantity, load_kg) VALUES (?, ?, ?, ?, ?)',
        name,
        loadType,
        category,
        qty,
        kg
      );
    }
  }
  const ph = await db.getFirstAsync('SELECT id FROM phases WHERE is_active = 1 LIMIT 1');
  if (!ph) {
    await db.runAsync(
      'INSERT INTO phases (name, goal_type, volume_target, is_active) VALUES (?, ?, ?, 1)',
      'Build — High Volume',
      'build',
      'high'
    );
  }
}

// ───────────────────────────── reads ─────────────────────────────
export async function fetchEquipment() {
  const db = await getDb();
  const rows = await db.getAllAsync(
    'SELECT id, name, load_type, category, quantity, load_kg FROM equipment ORDER BY id'
  );
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    loadType: r.load_type,
    category: r.category,
    quantity: r.quantity,
    loadKg: r.load_kg,
  }));
}

export async function fetchActivePhase() {
  const db = await getDb();
  const r = await db.getFirstAsync(
    'SELECT id, name, goal_type, volume_target FROM phases WHERE is_active = 1 LIMIT 1'
  );
  return r
    ? { id: r.id, name: r.name, goalType: r.goal_type, volumeTarget: r.volume_target }
    : null;
}

export async function fetchMovements() {
  const db = await getDb();
  // m.* rather than a column list: if an upgrade was rolled back, the older table
  // simply lacks slug/seconds_per_rep/retired and the defaults below apply.
  const rows = await db.getAllAsync(`
    SELECT m.*, mg.name AS muscle, mmg.emphasis
    FROM movements m
    LEFT JOIN movement_muscle_groups mmg ON mmg.movement_id = m.id
    LEFT JOIN muscle_groups mg ON mg.id = mmg.muscle_group_id
  `);
  // Fold the muscle rows into each movement.
  const byId = new Map();
  for (const r of rows) {
    if (r.retired) continue; // no longer in the library; kept only for history
    let mv = byId.get(r.id);
    if (!mv) {
      mv = {
        id: r.id,
        slug: r.slug ?? null,
        name: r.name,
        pattern: r.movement_pattern,
        loadType: r.required_load_type,
        category: r.required_equipment,
        measure: r.measure,
        target: r.target_default,
        cue: r.cue,
        complexity: r.complexity,
        complexOnly: !!r.complex_only,
        mobility: !!r.mobility,
        unilateral: !!r.unilateral,
        seconds: r.est_seconds_per_set,
        secondsPerRep: r.seconds_per_rep ?? null,
        muscles: [],
      };
      byId.set(r.id, mv);
    }
    if (r.muscle) mv.muscles.push({ name: r.muscle, emphasis: r.emphasis });
  }
  return [...byId.values()];
}

// The named workout library (CrossFit-style WODs etc.), assembled with their moves.
export async function fetchWorkouts() {
  const db = await getDb();
  const ws = await db.getAllAsync(
    'SELECT id, name, format, scheme, cap_minutes, rounds, rep_scheme, ladder, emom_minutes, equipment, buy_in, substitutions FROM workouts ORDER BY id'
  );
  const moves = await db.getAllAsync(
    'SELECT workout_id, seq, name, reps, increment_per_min FROM workout_movements ORDER BY workout_id, seq'
  );
  const byWorkout = new Map();
  for (const mv of moves) {
    if (!byWorkout.has(mv.workout_id)) byWorkout.set(mv.workout_id, []);
    byWorkout.get(mv.workout_id).push({ name: mv.name, reps: mv.reps, incrementPerMin: mv.increment_per_min });
  }
  const parse = (s, fallback) => {
    if (!s) return fallback;
    try {
      return JSON.parse(s);
    } catch {
      return fallback;
    }
  };
  return ws.map((w) => ({
    id: w.id,
    name: w.name,
    format: w.format,
    scheme: w.scheme,
    capMinutes: w.cap_minutes,
    rounds: w.rounds,
    repScheme: w.rep_scheme,
    ladder: parse(w.ladder, null),
    emomMinutes: w.emom_minutes,
    equipment: parse(w.equipment, []),
    buyIn: parse(w.buy_in, null),
    substitutions: parse(w.substitutions, []),
    movements: byWorkout.get(w.id) || [],
  }));
}

// Progressed BASE targets (intensity-neutral) per movement, set by the engine
// after each session. The suggester layers periodisation/level intensity on top.
export async function getMovementProgress() {
  const db = await getDb();
  const rows = await db.getAllAsync('SELECT movement_id, target_reps FROM movement_progress');
  const map = {};
  for (const r of rows) map[r.movement_id] = r.target_reps;
  return map;
}

export async function fetchComplexes() {
  const db = await getDb();
  const complexes = await db.getAllAsync(
    'SELECT id, name, description, sets_equivalent FROM complexes'
  );
  const result = [];
  for (const c of complexes) {
    const movements = await db.getAllAsync(
      `SELECT m.name, m.required_load_type AS loadType, m.required_equipment AS category,
              cm.reps_default AS reps, cm.sequence_order AS sequence
       FROM complex_movements cm JOIN movements m ON m.id = cm.movement_id
       WHERE cm.complex_id = ? ORDER BY cm.sequence_order`,
      c.id
    );
    const muscles = await db.getAllAsync(
      `SELECT mg.name, cmg.emphasis FROM complex_muscle_groups cmg
       JOIN muscle_groups mg ON mg.id = cmg.muscle_group_id WHERE cmg.complex_id = ?`,
      c.id
    );
    result.push({
      id: c.id,
      name: c.name,
      description: c.description,
      setsEquivalent: c.sets_equivalent,
      movements,
      muscles,
      categoriesNeeded: [...new Set(movements.map((m) => m.category).filter(Boolean))],
    });
  }
  return result;
}

// 7-day credited-set tally per muscle group, merged with all groups so a new
// user sees every group at full deficit. Replaces the Postgres muscle_group_gap view.
export async function fetchMuscleGap() {
  const db = await getDb();
  const groups = await db.getAllAsync(
    'SELECT id, name, weekly_set_target_min, per_session_cap FROM muscle_groups'
  );

  const tally = await db.getAllAsync(`
    SELECT mgid, SUM(credited) AS credited FROM (
      SELECT mmg.muscle_group_id AS mgid,
             SUM(CASE WHEN mmg.emphasis = 'primary' THEN 1.0 ELSE 0.5 END) AS credited
      FROM session_movements sm
      JOIN workout_sessions ws ON ws.id = sm.session_id
      JOIN movement_muscle_groups mmg ON mmg.movement_id = sm.movement_id
      WHERE ws.completed_at IS NOT NULL
        AND ws.date >= date('now', '-7 days', 'localtime')
        AND ws.session_type != 'complex'
      GROUP BY mmg.muscle_group_id
      UNION ALL
      SELECT cmg.muscle_group_id AS mgid,
             SUM(c.sets_equivalent * 0.5 * (CASE WHEN cmg.emphasis = 'primary' THEN 1.0 ELSE 0.5 END)) AS credited
      FROM workout_sessions ws
      JOIN complexes c ON c.id = ws.complex_id
      JOIN complex_muscle_groups cmg ON cmg.complex_id = c.id
      WHERE ws.completed_at IS NOT NULL
        AND ws.date >= date('now', '-7 days', 'localtime')
        AND ws.session_type = 'complex'
      GROUP BY cmg.muscle_group_id
    ) GROUP BY mgid
  `);
  const creditedById = new Map(tally.map((t) => [t.mgid, Number(t.credited) || 0]));

  return groups
    .map((g) => {
      const credited = creditedById.get(g.id) || 0;
      return {
        muscleGroupId: g.id,
        name: g.name,
        targetMin: g.weekly_set_target_min,
        perSessionCap: g.per_session_cap,
        creditedSets7d: credited,
        deficitToFloor: g.weekly_set_target_min - credited,
      };
    })
    .sort((a, b) => b.deficitToFloor - a.deficitToFloor);
}

// Total finished sessions, ever (drives the one-time rating prompt).
export async function countCompletedSessions() {
  const db = await getDb();
  const row = await db.getFirstAsync('SELECT COUNT(*) AS n FROM workout_sessions WHERE completed_at IS NOT NULL');
  return row?.n ?? 0;
}

export async function fetchRecentSessions(limit = 90) {
  const db = await getDb();
  const rows = await db.getAllAsync(
    'SELECT id, date, session_type, format, plan_slot, completed_at FROM workout_sessions ORDER BY date DESC, id DESC LIMIT ?',
    limit
  );
  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    sessionType: r.session_type,
    format: r.format,
    planSlot: r.plan_slot,
    completedAt: r.completed_at,
  }));
}

// Completed workouts (not runs), newest first, with a quick volume tally per
// session. Drives both the recent-workouts list and the weekly-volume chart.
export async function fetchWorkoutHistory(limit = 60) {
  const db = await getDb();
  const rows = await db.getAllAsync(
    `SELECT ws.id, ws.date, ws.format, ws.name, ws.rpe,
            COUNT(DISTINCT sm.movement_id) AS moves,
            COALESCE(SUM(sm.reps), 0) AS total_reps
     FROM workout_sessions ws
     LEFT JOIN session_movements sm ON sm.session_id = ws.id
     WHERE ws.completed_at IS NOT NULL AND ws.format IS NOT NULL
     GROUP BY ws.id
     ORDER BY ws.date DESC, ws.id DESC
     LIMIT ?`,
    limit
  );
  return rows.map((r) => ({
    id: r.id,
    date: r.date,
    format: r.format,
    name: r.name,
    rpe: r.rpe,
    moves: r.moves,
    totalReps: r.total_reps,
  }));
}

// One session's logged performance, grouped by movement (reps per round/interval).
export async function fetchSessionDetail(sessionId) {
  const db = await getDb();
  const head = await db.getFirstAsync(
    'SELECT id, date, format, name, rpe, duration_minutes FROM workout_sessions WHERE id = ?',
    sessionId
  );
  const rows = await db.getAllAsync(
    `SELECT m.id AS movement_id, m.name, sm.set_number, sm.reps, sm.seconds
     FROM session_movements sm JOIN movements m ON m.id = sm.movement_id
     WHERE sm.session_id = ?
     ORDER BY m.name, sm.set_number`,
    sessionId
  );
  const byMv = new Map();
  for (const r of rows) {
    let g = byMv.get(r.movement_id);
    if (!g) {
      g = { name: r.name, sets: [] };
      byMv.set(r.movement_id, g);
    }
    g.sets.push(r.seconds != null ? { value: r.seconds, unit: 'sec' } : { value: r.reps, unit: 'reps' });
  }
  return head ? { ...head, movements: [...byMv.values()] } : null;
}

// Movements whose learned target has moved off the curated baseline — "getting
// stronger" highlights. Positive delta = progressed up.
export async function fetchProgressHighlights() {
  const db = await getDb();
  const rows = await db.getAllAsync(
    `SELECT m.name, m.measure, m.target_default AS base, mp.target_reps AS current
     FROM movement_progress mp JOIN movements m ON m.id = mp.movement_id
     WHERE mp.target_reps != m.target_default
     ORDER BY (mp.target_reps - m.target_default) DESC`
  );
  return rows.map((r) => ({
    name: r.name,
    measure: r.measure,
    base: r.base,
    current: r.current,
    delta: r.current - r.base,
  }));
}

// ───────────────────── progress tracking (You tab) ─────────────────────
export async function addProgressPhoto({ uri, note = null }) {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO progress_photos (date, uri, note, created_at) VALUES (?, ?, ?, ?)',
    dayKey(new Date()),
    uri,
    note,
    new Date().toISOString()
  );
}

// Oldest → newest, so first = your starting photo, last = most recent.
export async function fetchProgressPhotos() {
  const db = await getDb();
  const rows = await db.getAllAsync(
    'SELECT id, date, uri, note FROM progress_photos ORDER BY date ASC, id ASC'
  );
  return rows.map((r) => ({ id: r.id, date: r.date, uri: r.uri, note: r.note }));
}

export async function deleteProgressPhoto(id) {
  const db = await getDb();
  await db.runAsync('DELETE FROM progress_photos WHERE id = ?', id);
}

export async function logWeight({ weightKg }) {
  const db = await getDb();
  await db.runAsync(
    'INSERT INTO weight_log (date, weight_kg, created_at) VALUES (?, ?, ?)',
    dayKey(new Date()),
    weightKg,
    new Date().toISOString()
  );
}

// Oldest → newest for the trend sparkline.
export async function fetchWeights(limit = 60) {
  const db = await getDb();
  const rows = await db.getAllAsync(
    'SELECT id, date, weight_kg FROM weight_log ORDER BY date DESC, id DESC LIMIT ?',
    limit
  );
  return rows.map((r) => ({ id: r.id, date: r.date, weightKg: r.weight_kg })).reverse();
}

// ───────────────────────────── writes ─────────────────────────────
// A session is created only when completed (one row per day = done).
// Pool day logs explicit per-set rows from the dial: setRows = [{ movementId,
// setNumber, reps, loadKg }]. Complex day logs no set rows (credited via complex).
export async function completeWorkout({
  format, // 'amrap' | 'emom' | 'tabata' | 'quality' | 'for_time'
  name = null, // named workout (e.g. "Prison Mike"); null for generated sessions
  rpe = null, // 1–10 effort
  phaseId = null,
  planSlot = null, // which weekly plan session this satisfies
  equipmentIds = [],
  setRows = [],
  exercises = [], // [{ movement, unit, target }] — the prescribed stations, for progression
  durationMinutes = 20,
}) {
  const db = await getDb();
  let sessionId;
  await db.withTransactionAsync(async () => {
    const r = await db.runAsync(
      'INSERT INTO workout_sessions (date, session_type, format, name, rpe, phase_id, plan_slot, duration_minutes, completed_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      dayKey(new Date()),
      format, // session_type mirrors format (tally counts non-complex)
      format,
      name,
      rpe,
      phaseId,
      planSlot,
      durationMinutes,
      new Date().toISOString()
    );
    sessionId = r.lastInsertRowId;

    for (const eqId of equipmentIds) {
      await db.runAsync(
        'INSERT INTO session_equipment (session_id, equipment_id) VALUES (?, ?)',
        sessionId,
        eqId
      );
    }

    // Log one row per exercise per round/interval actually performed.
    {
      for (const row of setRows) {
        await db.runAsync(
          'INSERT INTO session_movements (session_id, movement_id, set_number, reps, seconds, load_kg) VALUES (?, ?, ?, ?, ?, ?)',
          sessionId,
          row.movementId,
          row.setNumber,
          row.reps ?? null,
          row.seconds ?? null,
          row.loadKg ?? null
        );
      }
    }

    // Progression: nudge each station's BASE target from RPE + actual reps. We
    // compute the change in displayed (prescribed) terms, then apply the same
    // delta to the intensity-neutral base so periodisation isn't double-counted.
    for (const ex of exercises) {
      const mid = ex.movement?.id;
      if (!mid || ex.target == null) continue;
      const measure = ex.unit === 'sec' ? 'time' : 'reps';
      const performed = setRows
        .filter((r) => r.movementId === mid)
        .map((r) => (measure === 'time' ? r.seconds : r.reps))
        .filter((n) => n != null);

      const prow = await db.getFirstAsync(
        'SELECT target_reps FROM movement_progress WHERE movement_id = ?',
        mid
      );
      let base;
      if (prow) base = prow.target_reps;
      else {
        const mrow = await db.getFirstAsync('SELECT target_default FROM movements WHERE id = ?', mid);
        base = mrow?.target_default ?? ex.target;
      }

      const delta = nextTarget({ current: ex.target, performed, rpe, measure }) - ex.target;
      const newBase = Math.max(1, base + delta);
      await db.runAsync(
        `INSERT INTO movement_progress (movement_id, target_reps) VALUES (?, ?)
         ON CONFLICT(movement_id) DO UPDATE SET target_reps = excluded.target_reps`,
        mid,
        newBase
      );
    }
  });
  return sessionId;
}
