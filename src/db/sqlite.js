import * as SQLite from 'expo-sqlite';
import seedData from './seedData';

// Local-first, single-user on-device database. No auth, no network. The rich
// schema lives here as SQLite DDL; the global library is seeded once from the
// bundled seedData.js (generated from the archived Exercises.csv).

const DB_NAME = 'workoutflow.db';
// Bump when the schema changes. On upgrade the DB is wiped + reseeded (fine while
// it's local/personal and the only "real" data is your own logged sessions, which
// during active schema churn we accept losing). v2 added equipment categories;
// v3 added movement measure + session seconds; v4 = curated library with
// per-move target_default + cue; v5 = format engine (session.format + rpe,
// movement_progress) + simplified equipment; v6 = plan_slot (which weekly plan
// session a completion satisfies); v7 = profile personalisation (fitness_level +
// owned_equipment) from onboarding; v8 = movement.mobility + named workout library
// (workouts + workout_movements), seeded from db/seed/content; v9 = force-heal
// workout_sessions.name for devices that migrated to a partial v8 (missing that column);
// v10 = content update (EMOM Grinder → clean 16-min 2-cycle) — forces a reseed.
const SCHEMA_VERSION = 10;

// Drop order: children before parents (FK-safe). NOTE: progress_photos and weight_log
// are USER DATA and are deliberately NOT dropped here — a library reseed must never
// wipe the user's photos/weight (they're created additively by CREATE TABLE IF NOT EXISTS).
const DROP_ALL = `
DROP TABLE IF EXISTS workout_movements;
DROP TABLE IF EXISTS workouts;
DROP TABLE IF EXISTS session_movements;
DROP TABLE IF EXISTS session_equipment;
DROP TABLE IF EXISTS movement_progress;
DROP TABLE IF EXISTS workout_sessions;
DROP TABLE IF EXISTS profile;
DROP TABLE IF EXISTS complex_muscle_groups;
DROP TABLE IF EXISTS complex_movements;
DROP TABLE IF EXISTS complexes;
DROP TABLE IF EXISTS movement_muscle_groups;
DROP TABLE IF EXISTS movements;
DROP TABLE IF EXISTS muscle_groups;
DROP TABLE IF EXISTS formats;
DROP TABLE IF EXISTS phases;
DROP TABLE IF EXISTS equipment;
`;

let dbPromise = null;

export function getDb() {
  if (!dbPromise) dbPromise = SQLite.openDatabaseAsync(DB_NAME);
  return dbPromise;
}

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  goal TEXT,
  start_date TEXT,
  fitness_level TEXT,
  owned_equipment TEXT
);

-- Personal progress tracking (You tab). Added additively — created on launch by
-- CREATE TABLE IF NOT EXISTS, so no SCHEMA_VERSION bump / data wipe is needed.
CREATE TABLE IF NOT EXISTS progress_photos (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  uri TEXT NOT NULL,
  note TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS weight_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  weight_kg REAL NOT NULL,
  created_at TEXT
);

CREATE TABLE IF NOT EXISTS muscle_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  weekly_set_target_min INTEGER NOT NULL,
  per_session_cap INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS formats (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  scoring_type TEXT NOT NULL,
  default_duration_minutes INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  movement_pattern TEXT NOT NULL,
  required_load_type TEXT NOT NULL,
  required_equipment TEXT NOT NULL DEFAULT 'bodyweight',
  measure TEXT NOT NULL DEFAULT 'reps',
  target_default INTEGER NOT NULL DEFAULT 10,
  cue TEXT,
  unilateral INTEGER NOT NULL DEFAULT 0,
  complexity TEXT NOT NULL DEFAULT 'medium',
  complex_only INTEGER NOT NULL DEFAULT 0,
  mobility INTEGER NOT NULL DEFAULT 0,
  est_seconds_per_set INTEGER NOT NULL DEFAULT 60
);
CREATE TABLE IF NOT EXISTS workouts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  format TEXT NOT NULL,
  scheme TEXT,
  cap_minutes INTEGER,
  rounds INTEGER,
  rep_scheme TEXT,
  ladder TEXT,
  emom_minutes INTEGER,
  equipment TEXT,
  buy_in TEXT,
  substitutions TEXT
);
CREATE TABLE IF NOT EXISTS workout_movements (
  workout_id INTEGER NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  movement_id INTEGER,
  name TEXT NOT NULL,
  reps INTEGER,
  increment_per_min INTEGER,
  PRIMARY KEY (workout_id, seq)
);
CREATE TABLE IF NOT EXISTS movement_muscle_groups (
  movement_id INTEGER NOT NULL REFERENCES movements(id) ON DELETE CASCADE,
  muscle_group_id INTEGER NOT NULL REFERENCES muscle_groups(id) ON DELETE CASCADE,
  emphasis TEXT NOT NULL,
  PRIMARY KEY (movement_id, muscle_group_id)
);
CREATE TABLE IF NOT EXISTS complexes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE,
  description TEXT,
  sets_equivalent REAL NOT NULL DEFAULT 3
);
CREATE TABLE IF NOT EXISTS complex_movements (
  complex_id INTEGER NOT NULL REFERENCES complexes(id) ON DELETE CASCADE,
  movement_id INTEGER NOT NULL REFERENCES movements(id) ON DELETE CASCADE,
  sequence_order INTEGER NOT NULL,
  reps_default INTEGER,
  PRIMARY KEY (complex_id, sequence_order)
);
CREATE TABLE IF NOT EXISTS complex_muscle_groups (
  complex_id INTEGER NOT NULL REFERENCES complexes(id) ON DELETE CASCADE,
  muscle_group_id INTEGER NOT NULL REFERENCES muscle_groups(id) ON DELETE CASCADE,
  emphasis TEXT NOT NULL,
  PRIMARY KEY (complex_id, muscle_group_id)
);
CREATE TABLE IF NOT EXISTS equipment (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  load_type TEXT NOT NULL,
  category TEXT NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  load_kg REAL
);
CREATE TABLE IF NOT EXISTS phases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  goal_type TEXT NOT NULL,
  volume_target TEXT NOT NULL,
  is_active INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS workout_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL,
  session_type TEXT NOT NULL,
  format_id INTEGER,
  phase_id INTEGER,
  complex_id INTEGER,
  duration_minutes INTEGER,
  format TEXT,
  name TEXT,
  rpe INTEGER,
  plan_slot TEXT,
  completed_at TEXT
);
CREATE TABLE IF NOT EXISTS movement_progress (
  movement_id INTEGER PRIMARY KEY REFERENCES movements(id) ON DELETE CASCADE,
  target_reps INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS session_equipment (
  session_id INTEGER NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
  equipment_id INTEGER NOT NULL REFERENCES equipment(id) ON DELETE CASCADE,
  PRIMARY KEY (session_id, equipment_id)
);
CREATE TABLE IF NOT EXISTS session_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id INTEGER NOT NULL REFERENCES workout_sessions(id) ON DELETE CASCADE,
  movement_id INTEGER,
  set_number INTEGER NOT NULL,
  reps INTEGER,
  seconds INTEGER,
  load_kg REAL
);
CREATE INDEX IF NOT EXISTS idx_sessions_date ON workout_sessions(date);
CREATE INDEX IF NOT EXISTS idx_sm_session ON session_movements(session_id);
CREATE INDEX IF NOT EXISTS idx_mmg_movement ON movement_muscle_groups(movement_id);
`;

async function seedLibrary(db) {
  // muscle groups + a name→id map
  const mgId = {};
  for (const g of seedData.muscleGroups) {
    const r = await db.runAsync(
      'INSERT INTO muscle_groups (name, weekly_set_target_min, per_session_cap) VALUES (?, ?, ?)',
      g.name,
      g.targetMin,
      g.cap
    );
    mgId[g.name] = r.lastInsertRowId;
  }

  for (const f of seedData.formats) {
    await db.runAsync(
      'INSERT INTO formats (name, scoring_type, default_duration_minutes) VALUES (?, ?, ?)',
      f.name,
      f.scoringType,
      f.defaultDuration
    );
  }

  // movements + muscle mappings (primary + secondary); keep a name→id map for complexes
  const mvId = {};
  for (const m of seedData.movements) {
    const r = await db.runAsync(
      'INSERT INTO movements (name, movement_pattern, required_load_type, required_equipment, measure, target_default, cue, unilateral, complexity, complex_only, mobility, est_seconds_per_set) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      m.name,
      m.pattern,
      m.loadType,
      m.category,
      m.measure || 'reps',
      m.target ?? 10,
      m.cue ?? null,
      m.unilateral ? 1 : 0,
      m.complexity,
      m.complexOnly ? 1 : 0,
      m.mobility ? 1 : 0,
      m.seconds
    );
    mvId[m.name] = r.lastInsertRowId;
    for (const mm of m.muscles || []) {
      if (!mgId[mm.name]) continue;
      await db.runAsync(
        'INSERT INTO movement_muscle_groups (movement_id, muscle_group_id, emphasis) VALUES (?, ?, ?)',
        r.lastInsertRowId,
        mgId[mm.name],
        mm.emphasis
      );
    }
  }

  for (const c of seedData.complexes) {
    const r = await db.runAsync(
      'INSERT INTO complexes (name, description, sets_equivalent) VALUES (?, ?, ?)',
      c.name,
      c.description,
      c.setsEquivalent
    );
    const cid = r.lastInsertRowId;
    for (const cm of c.movements) {
      if (!mvId[cm.name]) continue;
      await db.runAsync(
        'INSERT INTO complex_movements (complex_id, movement_id, sequence_order, reps_default) VALUES (?, ?, ?, ?)',
        cid,
        mvId[cm.name],
        cm.sequence,
        cm.reps ?? null
      );
    }
    for (const cmg of c.muscles) {
      if (!mgId[cmg.name]) continue;
      await db.runAsync(
        'INSERT INTO complex_muscle_groups (complex_id, muscle_group_id, emphasis) VALUES (?, ?, ?)',
        cid,
        mgId[cmg.name],
        cmg.emphasis
      );
    }
  }

  // Named workout library (the curated workouts the user browses + does).
  for (const w of seedData.workouts || []) {
    const r = await db.runAsync(
      'INSERT INTO workouts (name, format, scheme, cap_minutes, rounds, rep_scheme, ladder, emom_minutes, equipment, buy_in, substitutions) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      w.name,
      w.format,
      w.scheme ?? null,
      w.capMinutes ?? null,
      w.rounds ?? null,
      w.repScheme ?? null,
      w.ladder ? JSON.stringify(w.ladder) : null,
      w.emomMinutes ?? null,
      w.equipment ? JSON.stringify(w.equipment) : null,
      w.buyIn ? JSON.stringify(w.buyIn) : null,
      w.substitutions && w.substitutions.length ? JSON.stringify(w.substitutions) : null
    );
    const wid = r.lastInsertRowId;
    let seq = 0;
    for (const mvt of w.movements || []) {
      await db.runAsync(
        'INSERT INTO workout_movements (workout_id, seq, movement_id, name, reps, increment_per_min) VALUES (?, ?, ?, ?, ?, ?)',
        wid,
        seq++,
        mvId[mvt.name] ?? null,
        mvt.name,
        mvt.reps ?? null,
        mvt.incrementPerMin ?? null
      );
    }
  }
}

async function hasColumn(db, table, col) {
  const cols = await db.getAllAsync(`PRAGMA table_info('${table}')`);
  return cols.some((c) => c.name === col);
}

// Open + migrate + seed. Self-healing: rebuilds whenever the version is old OR
// the actual on-disk schema is missing an expected column (so a half-migrated or
// hot-reloaded DB during dev always repairs itself on the next launch).
export async function initDb() {
  const db = await getDb();
  await db.execAsync(SCHEMA); // ensure tables exist (won't alter old ones)

  const verRow = await db.getFirstAsync('PRAGMA user_version');
  const version = verRow?.user_version ?? 0;
  const schemaCurrent =
    (await hasColumn(db, 'movements', 'measure')) &&
    (await hasColumn(db, 'movements', 'required_equipment')) &&
    (await hasColumn(db, 'movements', 'cue')) &&
    (await hasColumn(db, 'movements', 'target_default')) &&
    (await hasColumn(db, 'equipment', 'category')) &&
    (await hasColumn(db, 'session_movements', 'seconds')) &&
    (await hasColumn(db, 'workout_sessions', 'format')) &&
    (await hasColumn(db, 'workout_sessions', 'plan_slot')) &&
    (await hasColumn(db, 'profile', 'fitness_level')) &&
    (await hasColumn(db, 'profile', 'owned_equipment')) &&
    (await hasColumn(db, 'movements', 'mobility')) &&
    (await hasColumn(db, 'workout_sessions', 'name'));

  if (version < SCHEMA_VERSION || !schemaCurrent) {
    await db.execAsync('PRAGMA foreign_keys = OFF;');
    await db.execAsync(DROP_ALL); // wipe any old-shaped tables
    await db.execAsync(SCHEMA); // recreate at current shape
    await db.withTransactionAsync(async () => {
      await seedLibrary(db);
    });
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    await db.execAsync('PRAGMA foreign_keys = ON;');
  }
  return db;
}
