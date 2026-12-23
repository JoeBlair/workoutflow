import * as SQLite from 'expo-sqlite';
import seedData from './seedData';
import { migrate } from './migrate';

// Local-first, single-user on-device database. No auth, no network.
// Schema, migrations and the in-place exercise-library sync live in migrate.js.
// User data is never dropped: an upgrade only adds tables/columns and updates the
// library in place, inside one transaction that rolls back on any failure.

// Never rename: changing it would open an empty database and orphan users' history.
const DB_NAME = 'workoutflow.db';

let dbPromise = null;

export function getDb() {
  if (!dbPromise) dbPromise = SQLite.openDatabaseAsync(DB_NAME);
  return dbPromise;
}

export async function initDb() {
  const db = await getDb();
  const result = await migrate(db, seedData);
  if (!result.ok) {
    // Rolled back: the user's data is untouched and the next launch retries.
    console.warn('Database upgrade failed and was rolled back', result.error);
  }
  return db;
}
