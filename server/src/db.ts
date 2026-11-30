import { DatabaseSync } from 'node:sqlite'

// All SQL lives in this file. Moving to Postgres means replacing this module only
// (use pg + a transaction, same schema, JSONB for `data`).
export function openDb(path = process.env.DB_PATH ?? 'focus.db') {
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      seq INTEGER NOT NULL DEFAULT 0          -- per-user change counter
    );
    CREATE TABLE IF NOT EXISTS records (
      user_id TEXT NOT NULL REFERENCES users(id),
      kind TEXT NOT NULL,
      id TEXT NOT NULL,
      data TEXT NOT NULL,                      -- opaque JSON owned by the client
      updated_at INTEGER NOT NULL,             -- client clock, used only for LWW
      deleted INTEGER NOT NULL DEFAULT 0,
      seq INTEGER NOT NULL,                    -- server-assigned, drives pull cursor
      PRIMARY KEY (user_id, kind, id)
    );
    CREATE INDEX IF NOT EXISTS records_pull ON records(user_id, seq);
  `)
  return db
}
export type Db = ReturnType<typeof openDb>
