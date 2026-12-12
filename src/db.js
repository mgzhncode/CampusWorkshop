const Database = require('better-sqlite3');

function createDb(file = process.env.DB_FILE || 'workshops.db') {
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      name          TEXT NOT NULL,
      email         TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role          TEXT NOT NULL DEFAULT 'student' CHECK (role IN ('student','admin')),
      created_at    TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS workshops (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      title       TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      location    TEXT NOT NULL DEFAULT '',
      starts_at   TEXT NOT NULL,
      capacity    INTEGER NOT NULL CHECK (capacity > 0),
      created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      workshop_id INTEGER NOT NULL REFERENCES workshops(id) ON DELETE CASCADE,
      status      TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','cancelled')),
      created_at  TEXT NOT NULL DEFAULT (datetime('now')),
      cancelled_at TEXT
    );

    -- DB-level duplicate protection: one active booking per user per workshop.
    CREATE UNIQUE INDEX IF NOT EXISTS uq_active_booking
      ON bookings(user_id, workshop_id) WHERE status = 'confirmed';

    CREATE INDEX IF NOT EXISTS idx_bookings_workshop ON bookings(workshop_id, status);
    CREATE INDEX IF NOT EXISTS idx_workshops_starts ON workshops(starts_at);
  `);

  return db;
}

module.exports = { createDb };
