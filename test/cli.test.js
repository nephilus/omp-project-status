import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const bin = join(root, "bin", "omp-project-status.mjs");
const fixture = join(root, "examples", "pi-todo-session.example.jsonl");
const deletedFixture = join(root, "examples", "pi-todo-session-deleted.example.jsonl");

function run(args, options = {}) {
  return spawnSync(process.execPath, [bin, ...args], {
    cwd: root,
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      HOME: options.home ?? join(tmpdir(), "omp-project-status-cli-home"),
      XDG_CONFIG_HOME: join(options.home ?? join(tmpdir(), "omp-project-status-cli-home"), ".config"),
      XDG_STATE_HOME: join(options.home ?? join(tmpdir(), "omp-project-status-cli-home"), ".local", "state"),
      ...(options.env ?? {}),
    },
  });
}

function tempDir() {
  return mkdtempSync(join(tmpdir(), "omp-project-status-cli-"));
}

test("CLI export, show, and restore round-trip on the synthetic fixture", () => {
  const tmp = tempDir();
  try {
    const home = join(tmp, "home");
    const boardPath = join(tmp, "state", "board.json");
    const restoredPath = join(tmp, "restored-session.jsonl");

    const exported = run(["export-pi", "--session", fixture, "--out", boardPath], { home });
    assert.equal(exported.status, 0, exported.stderr);
    assert.match(exported.stdout, /Exported 2 rows/);
    assert.match(exported.stdout, /nextId=3/);
    assert.equal(statSync(boardPath).mode & 0o777, 0o600);
    assert.equal(statSync(join(tmp, "state")).mode & 0o777, 0o700);

    const board = JSON.parse(readFileSync(boardPath, "utf8"));
    assert.equal(board.version, 1);
    assert.equal(board.nextId, 3);
    assert.equal(board.rows[0].subject, "example: current state");
    assert.deepEqual(board.rows[0].metadata, { source: "example" });

    const shown = run(["show", "--board", boardPath], { home });
    assert.equal(shown.status, 0, shown.stderr);
    assert.match(shown.stdout, /Project status board \(2 rows\)/);
    assert.match(shown.stdout, /#1 \[pending\] example: current state/);

    const shownJson = run(["show", "--board", boardPath, "--json"], { home });
    assert.equal(shownJson.status, 0, shownJson.stderr);
    assert.deepEqual(JSON.parse(shownJson.stdout), board);

    const restored = run(
      ["restore-pi", "--board", boardPath, "--out", restoredPath, "--cwd", tmp],
      { home },
    );
    assert.equal(restored.status, 0, restored.stderr);
    assert.match(restored.stdout, /Restored 2 rows/);
    assert.equal(statSync(restoredPath).mode & 0o777, 0o600);

    const reexportPath = join(tmp, "state2", "board.json");
    const reexported = run(["export-pi", "--session", restoredPath, "--out", reexportPath], { home });
    assert.equal(reexported.status, 0, reexported.stderr);
    const reexportedBoard = JSON.parse(readFileSync(reexportPath, "utf8"));
    assert.equal(reexportedBoard.nextId, board.nextId);
    assert.deepEqual(
      reexportedBoard.rows.map(({ updatedAt, ...row }) => row),
      board.rows.map(({ updatedAt, ...row }) => row),
    );
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("CLI export-pi keeps deleted rows by default and --exclude-deleted drops tombstones", () => {
  const tmp = tempDir();
  try {
    const home = join(tmp, "home");
    const losslessPath = join(tmp, "state-lossless", "board.json");
    const filteredPath = join(tmp, "state-filtered", "board.json");
    const restoredPath = join(tmp, "restored-deleted.jsonl");

    const lossless = run(["export-pi", "--session", deletedFixture, "--out", losslessPath], { home });
    assert.equal(lossless.status, 0, lossless.stderr);
    const losslessBoard = JSON.parse(readFileSync(losslessPath, "utf8"));
    assert.deepEqual(losslessBoard.rows.map((row) => row.id), [1, 2, 11, 12]);
    assert.equal(losslessBoard.rows[2].status, "deleted");
    assert.equal(losslessBoard.nextId, 18);

    const filtered = run(
      ["export-pi", "--session", deletedFixture, "--out", filteredPath, "--exclude-deleted"],
      { home },
    );
    assert.equal(filtered.status, 0, filtered.stderr);
    assert.match(filtered.stdout, /Exported 2 rows/);
    assert.match(filtered.stdout, /nextId=18/);
    const filteredBoard = JSON.parse(readFileSync(filteredPath, "utf8"));
    assert.deepEqual(filteredBoard.rows.map((row) => row.id), [1, 2]);
    assert.equal(filteredBoard.nextId, 18);

    const restored = run(
      ["restore-pi", "--board", filteredPath, "--out", restoredPath, "--cwd", tmp],
      { home },
    );
    assert.equal(restored.status, 0, restored.stderr);
    const reexportPath = join(tmp, "state-reexport", "board.json");
    const reexported = run(
      ["export-pi", "--session", restoredPath, "--out", reexportPath, "--exclude-deleted"],
      { home },
    );
    assert.equal(reexported.status, 0, reexported.stderr);
    const reexportedBoard = JSON.parse(readFileSync(reexportPath, "utf8"));
    assert.deepEqual(reexportedBoard.rows.map((row) => row.id), [1, 2]);
    assert.equal(reexportedBoard.nextId, 18);

    const badFlag = run(["export-pi", "--exclude-deleted=yes"], { home });
    assert.equal(badFlag.status, 2);
    assert.match(badFlag.stderr, /does not take a value/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("CLI uses OMP_PROJECT_STATUS_BOARD when --out is omitted", () => {
  const tmp = tempDir();
  try {
    const home = join(tmp, "home");
    const envBoard = join(tmp, "env-state", "board.json");
    const result = run(["export-pi", "--session", fixture], {
      home,
      env: { OMP_PROJECT_STATUS_BOARD: envBoard },
    });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(readFileSync(envBoard, "utf8")).rows.length, 2);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("CLI reports usage and runtime errors with distinct exit codes", () => {
  const tmp = tempDir();
  try {
    const home = join(tmp, "home");
    const emptySession = join(tmp, "empty.jsonl");
    writeFileSync(emptySession, '{"type":"session","version":3}\n');

    const missingSnapshot = run(["export-pi", "--session", emptySession, "--out", join(tmp, "b.json")], { home });
    assert.equal(missingSnapshot.status, 1);
    assert.match(missingSnapshot.stderr, /No rpiv-todo-state snapshot found/);

    const missingFlag = run(["export-pi"], { home });
    assert.equal(missingFlag.status, 2);
    assert.match(missingFlag.stderr, /export-pi requires --session/);

    const unknown = run(["export-pi", "--bogus", "x"], { home });
    assert.equal(unknown.status, 2);
    assert.match(unknown.stderr, /Unknown option/);

    const help = run(["--help"], { home });
    assert.equal(help.status, 0);
    assert.match(help.stdout, /usage:/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
