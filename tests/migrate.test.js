const test = require('node:test');
const assert = require('node:assert');

const seed = require('../src/db/seedData');
const { migrate, SCHEMA_VERSION } = require('../src/db/migrate');
const { buildV11 } = require('./fixtures/schema-v11');
const { openTestDb } = require('./helpers/sqliteAdapter');

const clone = (x) => JSON.parse(JSON.stringify(x));
// node:sqlite returns null-prototype rows; make them plain for deepStrictEqual.
const plain = (r) => (r ? { ...r } : r);
const one = (db, sql, ...p) => plain(db.raw.prepare(sql).get(...p));
const all = (db, sql, ...p) => db.raw.prepare(sql).all(...p).map(plain);
const count = (db, table) => one(db, `SELECT COUNT(*) AS n FROM ${table}`).n;
const USER_TABLES = [
  'profile',
  'workout_sessions',
  'session_movements',
  'session_equipment',
  'movement_progress',
  'equipment',
  'phases',
  'progress_photos',
  'weight_log',
];

// A v1.0 (schema 11) phone, exactly as shipped, with a few weeks of real use.
async function v11PhoneWithHistory() {
  const db = openTestDb();
  await buildV11(db, seed);
  const id = (name) => one(db, 'SELECT id FROM movements WHERE name = ?', name).id;
  db.raw.exec(`
    INSERT INTO profile (id, goal, start_date, fitness_level, owned_equipment)
      VALUES (1, '4', '2026-12-01', 'returning', '["kettlebell"]');
    INSERT INTO equipment (name, load_type, category) VALUES ('Kettlebell', 'fixed', 'kettlebell');
    INSERT INTO phases (name, goal_type, volume_target, is_active) VALUES ('Build', 'build', 'high', 1);
    INSERT INTO workout_sessions (date, session_type, format, rpe, plan_slot, completed_at)
      VALUES ('2026-12-02', 'emom', 'emom', 7, 'w0-wo0', '2026-12-02T08:00:00Z'),
             ('2026-12-04', 'amrap', 'amrap', 8, 'w0-wo1', '2026-12-04T08:00:00Z');
    INSERT INTO session_equipment (session_id, equipment_id) VALUES (1, 1);
    INSERT INTO progress_photos (date, uri, note) VALUES ('2026-12-05', 'file:///p1.jpg', 'day 1');
    INSERT INTO weight_log (date, weight_kg) VALUES ('2026-12-05', 81.5);
  `);
  const ins = db.raw.prepare('INSERT INTO session_movements (session_id, movement_id, set_number, reps, seconds) VALUES (?, ?, ?, ?, ?)');
  ins.run(1, id('Push-Up'), 1, 12, null);
  ins.run(1, id('KB Swing'), 2, 20, null);
  ins.run(2, id('Plank'), 1, null, 40);
  const prog = db.raw.prepare('INSERT INTO movement_progress (movement_id, target_reps) VALUES (?, ?)');
  prog.run(id('Push-Up'), 14);
  prog.run(id('KB Swing'), 22);
  return db;
}

function snapshot(db) {
  const out = {};
  for (const t of USER_TABLES) out[t] = all(db, `SELECT * FROM ${t} ORDER BY rowid`);
  out.movementNames = all(db, 'SELECT id, name FROM movements ORDER BY id');
  return out;
}

test('upgrade from schema 11 keeps every user row and every movement id', async () => {
  const db = await v11PhoneWithHistory();
  const before = snapshot(db);

  const r = await migrate(db, seed);
  assert.equal(r.ok, true, r.error && r.error.message);
  assert.equal(r.migrated, true);
  assert.equal(r.from, 11);
  assert.equal(one(db, 'PRAGMA user_version').user_version, SCHEMA_VERSION);

  const after = snapshot(db);
  for (const t of USER_TABLES) assert.deepStrictEqual(after[t], before[t], `${t} changed`);
  // Same id → same exercise for the whole library.
  assert.deepStrictEqual(after.movementNames, before.movementNames);

  // History still resolves to the same exercises, now with permanent slugs.
  const logged = all(
    db,
    `SELECT m.name, m.slug FROM session_movements sm JOIN movements m ON m.id = sm.movement_id ORDER BY sm.id`
  );
  assert.deepStrictEqual(logged, [
    { name: 'Push-Up', slug: 'push-up' },
    { name: 'KB Swing', slug: 'kb-swing' },
    { name: 'Plank', slug: 'plank' },
  ]);
  assert.equal(one(db, 'SELECT COUNT(*) AS n FROM movements WHERE slug IS NULL').n, 0);
});

test('running the migration twice is safe', async () => {
  const db = await v11PhoneWithHistory();
  await migrate(db, seed);
  const once = snapshot(db);
  const libOnce = { movements: count(db, 'movements'), workouts: count(db, 'workouts'), mmg: count(db, 'movement_muscle_groups') };

  const again = await migrate(db, seed);
  assert.equal(again.ok, true);
  assert.equal(again.migrated, false); // nothing to do
  assert.deepStrictEqual(snapshot(db), once);

  // Force a full re-sync (as a library-content update would) — still no duplicates or losses.
  const changed = clone(seed);
  changed.movements[0].cue = 'Updated cue.';
  await migrate(db, changed);
  await migrate(db, changed);
  assert.deepStrictEqual(snapshot(db), once);
  assert.deepStrictEqual(
    { movements: count(db, 'movements'), workouts: count(db, 'workouts'), mmg: count(db, 'movement_muscle_groups') },
    libOnce
  );
  assert.equal(one(db, 'SELECT cue FROM movements WHERE slug = ?', changed.movements[0].slug).cue, 'Updated cue.');
});

test('a failed migration rolls back and keeps the user data', async () => {
  const db = await v11PhoneWithHistory();
  const before = snapshot(db);
  const colsBefore = all(db, "PRAGMA table_info('movements')").map((c) => c.name);

  const broken = clone(seed);
  broken.movements[40].slug = undefined; // a bad library update
  const r = await migrate(db, broken);

  assert.equal(r.ok, false);
  assert.ok(r.error);
  assert.equal(one(db, 'PRAGMA user_version').user_version, 11); // retries next launch
  assert.deepStrictEqual(snapshot(db), before);
  // Even the ADD COLUMNs were rolled back.
  assert.deepStrictEqual(all(db, "PRAGMA table_info('movements')").map((c) => c.name), colsBefore);

  // And the next launch with a good library succeeds.
  const ok = await migrate(db, seed);
  assert.equal(ok.ok, true);
  assert.deepStrictEqual(snapshot(db).profile, before.profile);
});

test('fresh install creates the full library', async () => {
  const db = openTestDb();
  const r = await migrate(db, seed);
  assert.equal(r.ok, true, r.error && r.error.message);
  assert.equal(count(db, 'movements'), seed.movements.length);
  assert.equal(count(db, 'workouts'), seed.workouts.length);
  assert.equal(count(db, 'profile'), 0);
  assert.equal(one(db, 'PRAGMA user_version').user_version, SCHEMA_VERSION);
});

test('library updates happen in place: renames keep the id, removals retire', async () => {
  const db = await v11PhoneWithHistory();
  await migrate(db, seed);
  const pushId = one(db, "SELECT id FROM movements WHERE slug = 'push-up'").id;
  const swingId = one(db, "SELECT id FROM movements WHERE slug = 'kb-swing'").id;

  const next = clone(seed);
  next.movements.find((m) => m.slug === 'push-up').name = 'Push-Up (Full)';
  next.movements = next.movements.filter((m) => m.slug !== 'kb-swing');
  const r = await migrate(db, next);
  assert.equal(r.ok, true, r.error && r.error.message);

  assert.equal(one(db, 'SELECT name FROM movements WHERE id = ?', pushId).name, 'Push-Up (Full)');
  const swing = one(db, 'SELECT name, retired FROM movements WHERE id = ?', swingId);
  assert.deepStrictEqual(swing, { name: 'KB Swing', retired: 1 });
  // Progress and history still point at both.
  assert.equal(one(db, 'SELECT target_reps FROM movement_progress WHERE movement_id = ?', swingId).target_reps, 22);
  assert.equal(one(db, 'SELECT COUNT(*) AS n FROM session_movements WHERE movement_id = ?', swingId).n, 1);
});
