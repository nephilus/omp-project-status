import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createBoardActions } from "../src/board-actions.js";
import projectStatusExtension from "../src/extension.js";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const bin = join(root, "bin", "omp-project-status.mjs");
const fixture = join(root, "examples", "pi-todo-session.example.jsonl");

function tempDir() {
  return mkdtempSync(join(tmpdir(), "omp-project-status-history-"));
}

function historyPathFor(boardPath) {
  return join(dirname(boardPath), "board-history.db");
}

function readHistory(dbPath) {
  if (!existsSync(dbPath)) return null;
  const db = new DatabaseSync(dbPath);
  try {
    return db
      .prepare(
        "SELECT id, ts, row_id, event, subject, description, status, metadata FROM history ORDER BY id ASC",
      )
      .all();
  } finally {
    db.close();
  }
}

function historyColumns(dbPath) {
  const db = new DatabaseSync(dbPath);
  try {
    return db.prepare("PRAGMA table_info(history)").all().map((column) => column.name);
  } finally {
    db.close();
  }
}

function fakePi() {
  const tools = new Map();
  const commands = new Map();
  return {
    tools,
    commands,
    pi: {
      registerTool(definition) {
        tools.set(definition.name, definition);
      },
      registerCommand(name, definition) {
        commands.set(name, definition);
      },
    },
  };
}

function runCli(args, options = {}) {
  return spawnSync(process.execPath, [bin, ...args], {
    cwd: root,
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      HOME: options.home,
      XDG_CONFIG_HOME: join(options.home, ".config"),
      XDG_STATE_HOME: join(options.home, ".local", "state"),
    },
  });
}

test("project_status tool mutations append history beside board.json; reads do not", async () => {
  const tmp = tempDir();
  try {
    const boardPath = join(tmp, "state", "board.json");
    const dbPath = historyPathFor(boardPath);
    const { pi, tools, commands } = fakePi();
    projectStatusExtension(pi, { boardPath });

    const notified = [];
    await commands.get("project-status").handler("", {
      ui: { notify: (text, level) => notified.push({ text, level }) },
    });
    assert.equal(notified.length, 1);
    assert.equal(existsSync(dbPath), false, "read-only command must not create history");

    const tool = tools.get("project_status");
    await tool.execute("call-1", {
      action: "upsert",
      subject: "alpha: active",
      description: "first detail",
    });
    await tool.execute("call-list", { action: "list" });
    await tool.execute("call-2", {
      action: "upsert",
      id: 1,
      subject: "alpha: blocked",
      status: "blocked",
      description: "waiting on reviewer",
    });
    await tool.execute("call-3", { action: "delete", id: 1 });

    assert.equal(existsSync(dbPath), true);
    assert.equal(statSync(dbPath).mode & 0o777, 0o600);
    assert.deepEqual(historyColumns(dbPath), [
      "id",
      "ts",
      "row_id",
      "event",
      "subject",
      "description",
      "status",
      "metadata",
    ]);

    const rows = readHistory(dbPath);
    assert.equal(rows.length, 3);
    assert.deepEqual(rows.map((row) => row.event), ["create", "update", "delete"]);
    assert.deepEqual(rows.map((row) => row.row_id), [1, 1, 1]);
    assert.deepEqual(rows.map((row) => row.subject), [
      "alpha: active",
      "alpha: blocked",
      "alpha: blocked",
    ]);
    assert.deepEqual(rows.map((row) => row.status), ["pending", "blocked", "blocked"]);
    assert.deepEqual(rows.map((row) => row.description), [
      "first detail",
      "waiting on reviewer",
      "waiting on reviewer",
    ]);
    assert.ok(rows.every((row) => /^\d{4}-\d{2}-\d{2}T/.test(row.ts)));
    assert.deepEqual(rows.map((row) => JSON.parse(row.metadata)), [{}, {}, {}]);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("120 mutations prune history to the newest 100 rows", () => {
  const tmp = tempDir();
  try {
    const boardPath = join(tmp, "state", "board.json");
    const dbPath = historyPathFor(boardPath);
    const actions = createBoardActions({ boardPath });
    for (let i = 1; i <= 120; i += 1) {
      actions.upsert({
        subject: `prune: ${i}`,
        description: `mutation ${i}`,
        status: "pending",
      });
    }

    assert.equal(existsSync(dbPath), true);
    const rows = readHistory(dbPath);
    assert.equal(rows.length, 100);
    assert.deepEqual(
      rows.map((row) => row.id),
      Array.from({ length: 100 }, (_, index) => index + 21),
    );
    assert.deepEqual(
      rows.map((row) => row.row_id),
      Array.from({ length: 100 }, (_, index) => index + 21),
    );
    assert.equal(rows[0].subject, "prune: 21");
    assert.equal(rows[99].subject, "prune: 120");
    assert.equal(JSON.parse(readFileSync(boardPath, "utf8")).rows.length, 120);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("CLI export-pi records history beside board.json and history survives a board round-trip", () => {
  const tmp = tempDir();
  try {
    const home = join(tmp, "home");
    const boardPath = join(tmp, "state", "board.json");
    const restoredPath = join(tmp, "restored.jsonl");
    const dbPath = historyPathFor(boardPath);

    const exported = runCli(["export-pi", "--session", fixture, "--out", boardPath], { home });
    assert.equal(exported.status, 0, exported.stderr);
    assert.equal(existsSync(dbPath), true);
    let rows = readHistory(dbPath);
    assert.equal(rows.length, 2);
    assert.deepEqual(rows.map((row) => row.event), ["export", "export"]);
    assert.deepEqual(rows.map((row) => row.row_id), [1, 2]);
    assert.deepEqual(rows.map((row) => row.subject), [
      "example: current state",
      "other: queued",
    ]);
    assert.deepEqual(JSON.parse(rows[0].metadata), { source: "example" });

    const restored = runCli(
      ["restore-pi", "--board", boardPath, "--out", restoredPath, "--cwd", tmp],
      { home },
    );
    assert.equal(restored.status, 0, restored.stderr);
    rows = readHistory(dbPath);
    assert.equal(rows.length, 2, "restore-pi reads the board and must not append history");

    const actions = createBoardActions({ boardPath });
    actions.upsert({ subject: "roundtrip: added", description: "between exports" });
    rows = readHistory(dbPath);
    assert.equal(rows.length, 3);
    assert.equal(rows[2].event, "create");
    assert.equal(rows[2].row_id, 3);
    assert.equal(rows[2].subject, "roundtrip: added");

    const reexported = runCli(
      ["export-pi", "--session", restoredPath, "--out", boardPath],
      { home },
    );
    assert.equal(reexported.status, 0, reexported.stderr);
    rows = readHistory(dbPath);
    assert.equal(rows.length, 5);
    assert.deepEqual(rows.map((row) => row.id), [1, 2, 3, 4, 5]);
    assert.deepEqual(rows.map((row) => row.event), [
      "export",
      "export",
      "create",
      "export",
      "export",
    ]);
    assert.equal(rows[0].subject, "example: current state");
    assert.equal(rows[2].subject, "roundtrip: added");
    assert.equal(JSON.parse(readFileSync(boardPath, "utf8")).rows.length, 2);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
