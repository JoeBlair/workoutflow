// Database schema + migrations + in-place exercise-library sync.
//
// RULES (the reason this file exists):
//   • User data is NEVER dropped or cleared: profile, workout_sessions,
//     session_movements, session_equipment, movement_progress, equipment, phases,
//     progress_photos, weight_log.
//   • Schema changes are additive (CREATE TABLE IF NOT EXISTS / ADD COLUMN), run in
//     ONE transaction with the library sync. If anything fails, the transaction
//     rolls back, the user's data stays exactly as it was, and the next launch
//     tries again.
//   • The exercise library is updated IN PLACE, matched by permanent slug (or by
//     name for rows from before slugs existed), so existing movement ids keep
//     pointing at the same exercise and history/progress stay valid. Exercises
//     removed from the library are marked retired, never deleted.
//   • Running it again is a no-op.
//
// Takes an expo-sqlite-style async adapter (execAsync, runAsync, getAllAsync,
// getFirstAsync, withTransactionAsync), so tests can drive it with node:sqlite.
// CommonJS + no React Native imports for `node --test`.

// Bump when the schema changes, and add the columns to ENSURE_COLUMNS / TABLES.
//   11 = v1.0 (build 8)
//   12 = permanent movement slugs, seconds_per_rep, retired flag, meta table;
//        the destructive drop-and-reseed upgrade is gone.
const SCHEMA_VERSION = 12;

const TABLES = `
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT
);
CREATE TABLE IF NOT EXISTS profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  goal TEXT,
  start_date TEXT,
  fitness_level TEXT,
  owned_equipment TEXT
);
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
  est_seconds_per_set INTEGER NOT NULL DEFAULT 60,
  slug TEXT,
  seconds_per_rep REAL,
  retired INTEGER NOT NULL DEFAULT 0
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
`;

// Created after columns exist (an older table may lack them until ADD COLUMN).
const INDEXES = `
CREATE INDEX IF NOT EXISTS idx_sessions_date ON workout_sessions(date);
CREATE INDEX IF NOT EXISTS idx_sm_session ON session_movements(session_id);
CREATE INDEX IF NOT EXISTS idx_mmg_movement ON movement_muscle_groups(movement_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_movements_slug ON movements(slug);
`;

// Every column added after a table first shipped. Missing ones are added in place
// (covers v11 phones and older development databases). ADD COLUMN only, never drop.
const ENSURE_COLUMNS = [
  ['profile', 'start_date', 'TEXT'],
  ['profile', 'fitness_level', 'TEXT'],
  ['profile', 'owned_equipment', 'TEXT'],
  ['movements', 'required_equipment', "TEXT NOT NULL DEFAULT 'bodyweight'"],
  ['movements', 'measure', "TEXT NOT NULL DEFAULT 'reps'"],
  ['movements', 'target_default', 'INTEGER NOT NULL DEFAULT 10'],
  ['movements', 'cue', 'TEXT'],
  ['movements', 'unilateral', 'INTEGER NOT NULL DEFAULT 0'],
  ['movements', 'complexity', "TEXT NOT NULL DEFAULT 'medium'"],
  ['movements', 'complex_only', 'INTEGER NOT NULL DEFAULT 0'],
  ['movements', 'mobility', 'INTEGER NOT NULL DEFAULT 0'],
  ['movements', 'est_seconds_per_set', 'INTEGER NOT NULL DEFAULT 60'],
  ['movements', 'slug', 'TEXT'],
  ['movements', 'seconds_per_rep', 'REAL'],
  ['movements', 'retired', 'INTEGER NOT NULL DEFAULT 0'],
  ['equipment', 'category', "TEXT NOT NULL DEFAULT 'bodyweight'"],
  ['equipment', 'quantity', 'INTEGER NOT NULL DEFAULT 1'],
  ['equipment', 'load_kg', 'REAL'],
  ['workout_sessions', 'format_id', 'INTEGER'],
  ['workout_sessions', 'phase_id', 'INTEGER'],
  ['workout_sessions', 'complex_id', 'INTEGER'],
  ['workout_sessions', 'duration_minutes', 'INTEGER'],
  ['workout_sessions', 'format', 'TEXT'],
  ['workout_sessions', 'name', 'TEXT'],
  ['workout_sessions', 'rpe', 'INTEGER'],
  ['workout_sessions', 'plan_slot', 'TEXT'],
  ['workout_sessions', 'completed_at', 'TEXT'],
  ['session_movements', 'reps', 'INTEGER'],
  ['session_movements', 'seconds', 'INTEGER'],
  ['session_movements', 'load_kg', 'REAL'],
  ['workouts', 'scheme', 'TEXT'],
  ['workouts', 'cap_minutes', 'INTEGER'],
  ['workouts', 'rounds', 'INTEGER'],
  ['workouts', 'rep_scheme', 'TEXT'],
  ['workouts', 'ladder', 'TEXT'],
  ['workouts', 'emom_minutes', 'INTEGER'],
  ['workouts', 'equipment', 'TEXT'],
  ['workouts', 'buy_in', 'TEXT'],
  ['workouts', 'substitutions', 'TEXT'],
  ['workout_movements', 'movement_id', 'INTEGER'],
  ['workout_movements', 'reps', 'INTEGER'],
  ['workout_movements', 'increment_per_min', 'INTEGER'],
];

// Cheap, stable fingerprint of the bundled library, so an app update that only
// changes exercise content still re-syncs the library (without a schema bump).
function libraryHash(seed) {
  const s = JSON.stringify(seed);
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${s.length}:${(h >>> 0).toString(16)}`;
}

async function columnsOf(db, table) {
  const rows = await db.getAllAsync(`PRAGMA table_info('${table}')`);
  return new Set(rows.map((r) => r.name));
}

async function ensureColumns(db) {
  const cache = {};
  for (const [table, col, ddl] of ENSURE_COLUMNS) {
    cache[table] = cache[table] || (await columnsOf(db, table));
    if (!cache[table].has(col)) {
      await db.execAsync(`ALTER TABLE ${table} ADD COLUMN ${col} ${ddl};`);
      cache[table].add(col);
    }
  }
}

const loadType = (m) => m.loadType;
const nul = (v) => (v === undefined ? null : v);

// Update the exercise library in place. Never deletes a movement.
async function syncLibrary(db, seed) {
  // Muscle groups + formats: upsert by unique name.
  for (const g of seed.muscleGroups) {
    await db.runAsync(
      `INSERT INTO muscle_groups (name, weekly_set_target_min, per_session_cap) VALUES (?, ?, ?)
       ON CONFLICT(name) DO UPDATE SET weekly_set_target_min = excluded.weekly_set_target_min,
         per_session_cap = excluded.per_session_cap`,
      g.name,
      g.targetMin,
      g.cap
    );
  }
  const mgId = {};
  for (const r of await db.getAllAsync('SELECT id, name FROM muscle_groups')) mgId[r.name] = r.id;

  for (const f of seed.formats) {
    await db.runAsync(
      `INSERT INTO formats (name, scoring_type, default_duration_minutes) VALUES (?, ?, ?)
       ON CONFLICT(name) DO UPDATE SET scoring_type = excluded.scoring_type,
         default_duration_minutes = excluded.default_duration_minutes`,
      f.name,
      f.scoringType,
      f.defaultDuration
    );
  }

  // Movements: match by slug, else by name (rows from before slugs existed).
  const existing = await db.getAllAsync('SELECT id, name, slug FROM movements');
  const bySlug = new Map(existing.filter((r) => r.slug).map((r) => [r.slug, r]));
  const byName = new Map(existing.map((r) => [r.name, r]));
  const mvId = {};
  const keep = new Set();
  for (const m of seed.movements) {
    if (!m.slug) throw new Error(`movement "${m.name}" has no slug`);
    let row = bySlug.get(m.slug);
    if (!row) {
      const named = byName.get(m.name);
      if (named && !named.slug) row = named;
    }
    const values = [
      m.slug,
      m.name,
      m.pattern,
      loadType(m),
      m.category,
      m.measure || 'reps',
      m.target ?? 10,
      nul(m.cue),
      m.unilateral ? 1 : 0,
      m.complexity,
      m.complexOnly ? 1 : 0,
      m.mobility ? 1 : 0,
      m.seconds ?? 60,
      nul(m.secondsPerRep),
    ];
    let id;
    if (row) {
      await db.runAsync(
        `UPDATE movements SET slug = ?, name = ?, movement_pattern = ?, required_load_type = ?,
           required_equipment = ?, measure = ?, target_default = ?, cue = ?, unilateral = ?,
           complexity = ?, complex_only = ?, mobility = ?, est_seconds_per_set = ?,
           seconds_per_rep = ?, retired = 0
         WHERE id = ?`,
        ...values,
        row.id
      );
      id = row.id;
    } else {
      const r = await db.runAsync(
        `INSERT INTO movements (slug, name, movement_pattern, required_load_type, required_equipment,
           measure, target_default, cue, unilateral, complexity, complex_only, mobility,
           est_seconds_per_set, seconds_per_rep, retired)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        ...values
      );
      id = r.lastInsertRowId;
    }
    mvId[m.name] = id;
    keep.add(id);
    await db.runAsync('DELETE FROM movement_muscle_groups WHERE movement_id = ?', id);
    for (const mm of m.muscles || []) {
      if (!mgId[mm.name]) continue;
      await db.runAsync(
        'INSERT INTO movement_muscle_groups (movement_id, muscle_group_id, emphasis) VALUES (?, ?, ?)',
        id,
        mgId[mm.name],
        mm.emphasis
      );
    }
  }
  // No longer in the library: retire (history and progress still reference it).
  for (const r of existing) {
    if (!keep.has(r.id)) await db.runAsync('UPDATE movements SET retired = 1 WHERE id = ?', r.id);
  }

  // Complexes: upsert by name, rebuild their child rows.
  for (const c of seed.complexes || []) {
    await db.runAsync(
      `INSERT INTO complexes (name, description, sets_equivalent) VALUES (?, ?, ?)
       ON CONFLICT(name) DO UPDATE SET description = excluded.description,
         sets_equivalent = excluded.sets_equivalent`,
      c.name,
      nul(c.description),
      c.setsEquivalent ?? 3
    );
    const cid = (await db.getFirstAsync('SELECT id FROM complexes WHERE name = ?', c.name)).id;
    await db.runAsync('DELETE FROM complex_movements WHERE complex_id = ?', cid);
    await db.runAsync('DELETE FROM complex_muscle_groups WHERE complex_id = ?', cid);
    for (const cm of c.movements || []) {
      if (!mvId[cm.name]) continue;
      await db.runAsync(
        'INSERT INTO complex_movements (complex_id, movement_id, sequence_order, reps_default) VALUES (?, ?, ?, ?)',
        cid,
        mvId[cm.name],
        cm.sequence,
        nul(cm.reps)
      );
    }
    for (const cmg of c.muscles || []) {
      if (!mgId[cmg.name]) continue;
      await db.runAsync(
        'INSERT INTO complex_muscle_groups (complex_id, muscle_group_id, emphasis) VALUES (?, ?, ?)',
        cid,
        mgId[cmg.name],
        cmg.emphasis
      );
    }
  }

  // Named workouts: library-only content (sessions store the workout NAME, not its
  // id), so upsert by name, rebuild their moves, and remove ones no longer shipped.
  const wanted = new Set();
  for (const w of seed.workouts || []) {
    wanted.add(w.name);
    await db.runAsync(
      `INSERT INTO workouts (name, format, scheme, cap_minutes, rounds, rep_scheme, ladder, emom_minutes, equipment, buy_in, substitutions)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(name) DO UPDATE SET format = excluded.format, scheme = excluded.scheme,
         cap_minutes = excluded.cap_minutes, rounds = excluded.rounds, rep_scheme = excluded.rep_scheme,
         ladder = excluded.ladder, emom_minutes = excluded.emom_minutes, equipment = excluded.equipment,
         buy_in = excluded.buy_in, substitutions = excluded.substitutions`,
      w.name,
      w.format,
      nul(w.scheme),
      nul(w.capMinutes),
      nul(w.rounds),
      nul(w.repScheme),
      w.ladder ? JSON.stringify(w.ladder) : null,
      nul(w.emomMinutes),
      w.equipment ? JSON.stringify(w.equipment) : null,
      w.buyIn ? JSON.stringify(w.buyIn) : null,
      w.substitutions && w.substitutions.length ? JSON.stringify(w.substitutions) : null
    );
    const wid = (await db.getFirstAsync('SELECT id FROM workouts WHERE name = ?', w.name)).id;
    await db.runAsync('DELETE FROM workout_movements WHERE workout_id = ?', wid);
    let seq = 0;
    for (const mvt of w.movements || []) {
      await db.runAsync(
        'INSERT INTO workout_movements (workout_id, seq, movement_id, name, reps, increment_per_min) VALUES (?, ?, ?, ?, ?, ?)',
        wid,
        seq++,
        nul(mvId[mvt.name]),
        mvt.name,
        nul(mvt.reps),
        nul(mvt.incrementPerMin)
      );
    }
  }
  for (const r of await db.getAllAsync('SELECT id, name FROM workouts')) {
    if (wanted.has(r.name)) continue;
    await db.runAsync('DELETE FROM workout_movements WHERE workout_id = ?', r.id);
    await db.runAsync('DELETE FROM workouts WHERE id = ?', r.id);
  }
}

async function readMeta(db, key) {
  try {
    const r = await db.getFirstAsync('SELECT value FROM meta WHERE key = ?', key);
    return r ? r.value : null;
  } catch {
    return null; // meta table doesn't exist yet (schema ≤ 11)
  }
}

// Bring the database to SCHEMA_VERSION with the current library. Returns
// { ok, migrated, from, error? }. Never throws: on failure everything is rolled
// back and the user's data is untouched.
async function migrate(db, seed) {
  try {
    await db.execAsync('PRAGMA journal_mode = WAL;');
  } catch {
    // not fatal (e.g. in-memory test databases)
  }
  await db.execAsync('PRAGMA foreign_keys = ON;');

  const from = (await db.getFirstAsync('PRAGMA user_version'))?.user_version ?? 0;
  if (from > SCHEMA_VERSION) return { ok: true, migrated: false, from }; // newer app wrote it; leave alone
  const hash = libraryHash(seed);
  if (from === SCHEMA_VERSION && (await readMeta(db, 'library_hash')) === hash) {
    return { ok: true, migrated: false, from };
  }

  try {
    await db.withTransactionAsync(async () => {
      await db.execAsync(TABLES);
      await ensureColumns(db);
      await syncLibrary(db, seed);
      await db.execAsync(INDEXES);
      await db.runAsync(
        `INSERT INTO meta (key, value) VALUES ('library_hash', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
        hash
      );
      await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
    });
    return { ok: true, migrated: true, from };
  } catch (error) {
    return { ok: false, migrated: false, from, error };
  }
}

module.exports = { SCHEMA_VERSION, migrate, syncLibrary, libraryHash, ENSURE_COLUMNS };
