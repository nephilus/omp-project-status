import { chmodSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const BOARD_HISTORY_DB_NAME = "board-history.db";
export const BOARD_HISTORY_LIMIT = 100;

const PRUNE_HISTORY_SQL =
  "DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY id DESC LIMIT 100)";

const CREATE_HISTORY_TABLE_SQL = `CREATE TABLE IF NOT EXISTS history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ts TEXT NOT NULL,
  row_id INTEGER,
  event TEXT NOT NULL,
  subject TEXT,
  description TEXT,
  status TEXT,
  metadata TEXT
)`;

export function boardHistoryPath(boardPath) {
  return join(dirname(resolve(boardPath)), BOARD_HISTORY_DB_NAME);
}

function ensureParentDir(dir) {
  const existed = existsSync(dir);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  if (!existed) {
    try {
      chmodSync(dir, 0o700);
    } catch {
      // Mode enforcement is best effort on filesystems without POSIX modes.
    }
  }
}

// Record one or more row snapshots in a single SQLite transaction. Each insert
// is followed by pruning to the newest BOARD_HISTORY_LIMIT rows.
export function recordBoardHistory(boardPath, entries, options = {}) {
  const list = (Array.isArray(entries) ? entries : [entries]).filter(Boolean);
  if (list.length === 0) return;

  const dbPath = boardHistoryPath(boardPath);
  ensureParentDir(dirname(dbPath));
  const db = new DatabaseSync(dbPath);
  try {
    try {
      chmodSync(dbPath, 0o600);
    } catch {
      // Mode enforcement is best effort on filesystems without POSIX modes.
    }
    db.exec("PRAGMA busy_timeout = 5000");
    db.exec(CREATE_HISTORY_TABLE_SQL);
    db.exec("BEGIN IMMEDIATE");
    try {
      const insert = db.prepare(
        "INSERT INTO history (ts, row_id, event, subject, description, status, metadata) VALUES (?, ?, ?, ?, ?, ?, ?)",
      );
      for (const entry of list) {
        const metadata =
          entry.metadata === undefined || entry.metadata === null
            ? null
            : JSON.stringify(entry.metadata);
        insert.run(
          entry.ts ?? options.now ?? new Date().toISOString(),
          entry.rowId ?? null,
          entry.event,
          entry.subject ?? null,
          entry.description ?? null,
          entry.status ?? null,
          metadata,
        );
        db.exec(PRUNE_HISTORY_SQL);
      }
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  } finally {
    db.close();
  }
}
