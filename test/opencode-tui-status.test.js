import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  compactSubject,
  contentWidth,
  readStatusSnapshot,
  sameSnapshot,
  startStatusWatcher,
  statusLines,
  truncateLine,
  visibleRows,
} from "../opencode/tui/status.js";
import { writeBoard } from "../src/board.js";

function tempEnv() {
  const tmp = mkdtempSync(join(tmpdir(), "omp-project-status-tui-status-"));
  const home = join(tmp, "home");
  const env = {
    HOME: home,
    XDG_CONFIG_HOME: join(tmp, "config"),
    XDG_STATE_HOME: join(tmp, "state"),
    OMP_PROJECT_STATUS_BOARD: join(tmp, "board", "board.json"),
  };
  mkdirSync(home, { recursive: true });
  return { tmp, env };
}

function waitFor(predicate, timeoutMs = 2000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      let ok = false;
      try {
        ok = Boolean(predicate());
      } catch {}
      if (ok) {
        resolve();
        return;
      }
      if (Date.now() - started > timeoutMs) {
        reject(new Error("timed out waiting for condition"));
        return;
      }
      setTimeout(tick, 10);
    };
    tick();
  });
}

test("readStatusSnapshot keeps visible rows in board order and formats one safe line per row", () => {
  const { tmp, env } = tempEnv();
  try {
    writeBoard(env.OMP_PROJECT_STATUS_BOARD, {
      version: 1,
      updatedAt: "2026-12-21T00:00:00.000Z",
      nextId: 8,
      rows: [
        { id: 1, subject: "alpha: pending", status: "pending" },
        { id: 2, subject: "beta: archived", status: "archived" },
        { id: 3, subject: "gamma: active\nwith\tnewline", status: "active" },
        { id: 4, subject: "delta: deleted", status: "deleted" },
        { id: 5, subject: "epsilon: meta archived", status: "blocked", metadata: { archived: true } },
        { id: 6, subject: "zeta: in progress", status: "in_progress" },
        { id: 7, subject: "eta: meta deleted", status: "pending", metadata: { deleted: true } },
      ],
    });

    const snapshot = readStatusSnapshot({ env });
    assert.equal(snapshot.kind, "rows");
    assert.equal(snapshot.boardPath, env.OMP_PROJECT_STATUS_BOARD);
    assert.deepEqual(
      snapshot.rows.map((row) => row.id),
      [1, 3, 6],
    );
    assert.equal(snapshot.rows[0].subject, "alpha: pending");
    assert.deepEqual(
      statusLines(snapshot, 80),
      ["alpha: pending", "gamma: active with newline", "zeta: in progress"],
    );
    assert.deepEqual(
      visibleRows([
        { id: 9, subject: "x", status: "pending" },
        { id: 10, subject: "y", status: "Deleted" },
        { id: 11, subject: "z", status: "ARCHIVED" },
      ]).map((row) => row.id),
      [9],
    );

    const narrow = statusLines(snapshot, 12);
    assert.equal(narrow.length, 3);
    assert.ok(narrow.every((line) => Array.from(line).length <= contentWidth(12)));
    assert.ok(narrow.every((line) => line.endsWith("…")));
    assert.equal(truncateLine("abcdefghij", 5), "abcd…");
    assert.equal(truncateLine("abc", 5), "abc");
    assert.equal(truncateLine("a\nb", 10), "a\nb");
    assert.equal(compactSubject("  one \n two\tthree  "), "one two three");
    assert.equal(compactSubject(" \n "), "(untitled)");
    assert.equal(sameSnapshot(snapshot, readStatusSnapshot({ env })), true);

    // Environment override wins over config; config boardPath resolves relative to the config file.
    const configured = join(tmp, "config", "omp-project-status", "config.json");
    mkdirSync(join(tmp, "config", "omp-project-status"), { recursive: true });
    writeFileSync(configured, JSON.stringify({ boardPath: "../../shared/board.json" }));
    const shared = join(tmp, "shared", "board.json");
    writeBoard(shared, {
      version: 1,
      updatedAt: "2026-12-21T00:00:00.000Z",
      nextId: 2,
      rows: [{ id: 1, subject: "configured: row", status: "pending" }],
    });
    assert.equal(readStatusSnapshot({ env }).rows[0].subject, "alpha: pending");
    const envWithoutOverride = { ...env };
    delete envWithoutOverride.OMP_PROJECT_STATUS_BOARD;
    const fromConfig = readStatusSnapshot({ env: envWithoutOverride });
    assert.equal(fromConfig.boardPath, shared);
    assert.deepEqual(fromConfig.rows.map((row) => row.subject), ["configured: row"]);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("missing, empty, deleted-only, malformed, and invalid-config boards are safe", () => {
  const { tmp, env } = tempEnv();
  try {
    const missing = readStatusSnapshot({ env });
    assert.equal(missing.kind, "empty");
    assert.deepEqual(statusLines(missing), ["No active rows."]);

    writeBoard(env.OMP_PROJECT_STATUS_BOARD, {
      version: 1,
      nextId: 3,
      rows: [
        { id: 1, subject: "gone: deleted", status: "deleted" },
        { id: 2, subject: "old: archived", status: "archived" },
      ],
    });
    const deletedOnly = readStatusSnapshot({ env });
    assert.equal(deletedOnly.kind, "empty");
    assert.deepEqual(deletedOnly.rows, []);
    assert.deepEqual(statusLines(deletedOnly, 80), ["No active rows."]);

    writeFileSync(env.OMP_PROJECT_STATUS_BOARD, "{bad");
    const malformed = readStatusSnapshot({ env });
    assert.equal(malformed.kind, "error");
    assert.equal(malformed.message, "Project status unavailable");
    assert.equal(malformed.detail, "Board file is malformed.");
    assert.deepEqual(statusLines(malformed, 80), [
      "Project status unavailable",
      "Board file is malformed.",
    ]);

    writeFileSync(
      env.OMP_PROJECT_STATUS_BOARD,
      JSON.stringify({ version: 1, rows: [{ id: 0, subject: "bad", status: "pending" }] }),
    );
    const invalidRow = readStatusSnapshot({ env });
    assert.equal(invalidRow.kind, "error");
    assert.equal(invalidRow.detail, "Board file is malformed.");

    const configDir = join(tmp, "config", "omp-project-status");
    mkdirSync(configDir, { recursive: true });
    writeFileSync(join(configDir, "config.json"), "{nope");
    const noEnv = { ...env };
    delete noEnv.OMP_PROJECT_STATUS_BOARD;
    const invalidConfig = readStatusSnapshot({ env: noEnv });
    assert.equal(invalidConfig.kind, "error");
    assert.equal(invalidConfig.message, "Project status unavailable");
    assert.equal(invalidConfig.detail, "Board config is invalid.");
    assert.deepEqual(statusLines(invalidConfig, 80), [
      "Project status unavailable",
      "Board config is invalid.",
    ]);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("status watcher refreshes on created, replaced, and removed board files and stops on dispose", async () => {
  const { tmp, env } = tempEnv();
  try {
    mkdirSync(join(tmp, "board"), { recursive: true });
    let observed = readStatusSnapshot({ env });
    const stop = startStatusWatcher({
      env,
      pollIntervalMs: 5_000,
      debounceMs: 5,
      onChange: () => {
        observed = readStatusSnapshot({ env });
      },
    });
    try {
      writeBoard(env.OMP_PROJECT_STATUS_BOARD, {
        version: 1,
        nextId: 2,
        rows: [{ id: 1, subject: "watch: first", status: "pending" }],
      });
      await waitFor(() => observed.kind === "rows" && observed.rows[0].subject === "watch: first");

      writeBoard(env.OMP_PROJECT_STATUS_BOARD, {
        version: 1,
        nextId: 2,
        rows: [{ id: 1, subject: "watch: replaced", status: "active" }],
      });
      await waitFor(() => observed.rows[0]?.subject === "watch: replaced");

      unlinkSync(env.OMP_PROJECT_STATUS_BOARD);
      await waitFor(() => observed.kind === "empty");
    } finally {
      stop();
    }

    writeBoard(env.OMP_PROJECT_STATUS_BOARD, {
      version: 1,
      nextId: 2,
      rows: [{ id: 1, subject: "watch: after stop", status: "pending" }],
    });
    await new Promise((resolve) => setTimeout(resolve, 80));
    assert.equal(observed.kind, "empty");
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("status watcher retries a missing parent directory and then tracks changes", async () => {
  const { tmp, env } = tempEnv();
  let stop;
  try {
    let observed = readStatusSnapshot({ env });
    stop = startStatusWatcher({
      env,
      pollIntervalMs: 20,
      debounceMs: 5,
      onChange: () => {
        observed = readStatusSnapshot({ env });
      },
    });
    writeBoard(env.OMP_PROJECT_STATUS_BOARD, {
      version: 1,
      nextId: 2,
      rows: [{ id: 1, subject: "watch: created parent", status: "pending" }],
    });
    await waitFor(() => observed.kind === "rows" && observed.rows[0].subject === "watch: created parent");

    writeBoard(env.OMP_PROJECT_STATUS_BOARD, {
      version: 1,
      nextId: 2,
      rows: [{ id: 1, subject: "watch: updated parent", status: "pending" }],
    });
    await waitFor(() => observed.rows[0]?.subject === "watch: updated parent");
  } finally {
    if (stop) stop();
    rmSync(tmp, { recursive: true, force: true });
  }
});
