#!/usr/bin/env node
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { DatabaseSync } from "node:sqlite";

const [rootArg, outDirArg] = process.argv.slice(2);
if (!rootArg || !outDirArg) {
  process.stderr.write("usage: history-drive.mjs <repo-root> <out-dir>\n");
  process.exit(2);
}

const root = resolve(rootArg);
const outDir = resolve(outDirArg);
mkdirSync(outDir, { recursive: true, mode: 0o700 });

const { createBoardActions } = await import(
  pathToFileURL(join(root, "src", "board-actions.js")).href
);
const boardPath = join(outDir, "board.json");
const actions = createBoardActions({ boardPath });
for (let i = 1; i <= 120; i += 1) {
  actions.upsert({
    subject: `prune: ${i}`,
    description: `mutation ${i}`,
    status: "pending",
  });
}

const dbPath = join(outDir, "board-history.db");
const db = new DatabaseSync(dbPath);
try {
  const rows = db
    .prepare("SELECT id, row_id, event, subject FROM history ORDER BY id ASC")
    .all();
  const count = db.prepare("SELECT COUNT(*) AS count FROM history").get().count;
  process.stdout.write(
    `${JSON.stringify(
      {
        boardPath,
        dbPath,
        mutations: 120,
        count,
        oldest: rows[0],
        newest: rows[rows.length - 1],
      },
      null,
      2,
    )}\n`,
  );
} finally {
  db.close();
}
