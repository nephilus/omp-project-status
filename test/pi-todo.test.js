import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import {
  boardFromPiSessionText,
  boardFromPiSnapshot,
  boardToPiTasks,
  extractLatestRpivTodoSnapshot,
  parsePiSessionJsonl,
  restorePiSessionJsonl,
} from "../src/pi-todo.js";

const here = dirname(fileURLToPath(import.meta.url));
const fixturePath = join(here, "..", "examples", "pi-todo-session.example.jsonl");

test("extractLatestRpivTodoSnapshot picks the newest rpiv-todo-state entry", () => {
  const text = readFileSync(fixturePath, "utf8");
  const snapshot = extractLatestRpivTodoSnapshot(text);
  assert.equal(snapshot.data.tasks.length, 2);
  assert.equal(snapshot.data.tasks[0].subject, "example: current state");
  assert.equal(snapshot.data.nextId, 3);
  assert.ok(snapshot.timestamp.endsWith("Z"));
});

test("parsePiSessionJsonl reports malformed lines; extract reports missing snapshot", () => {
  assert.throws(() => parsePiSessionJsonl('{"type":"session"}\n{bad}\n'), /line 2/);
  assert.throws(
    () => extractLatestRpivTodoSnapshot('{"type":"session","version":3}\n'),
    /No rpiv-todo-state snapshot/,
  );
});

test("boardFromPiSnapshot preserves tasks, metadata, and nextId", () => {
  const snapshot = {
    type: "custom",
    customType: "rpiv-todo-state",
    timestamp: "2026-12-20T00:02:00.000Z",
    data: {
      action: "set",
      params: {},
      tasks: [
        {
          id: 2,
          subject: "beta: queued",
          status: "pending",
          description: "next",
          owner: "team",
          metadata: { priority: "high" },
        },
        {
          id: 5,
          subject: "gamma: active",
          status: "pending",
          description: "",
          owner: "",
          metadata: {},
        },
      ],
      nextId: 6,
    },
  };
  const board = boardFromPiSnapshot(snapshot, { now: "2026-12-20T03:00:00.000Z" });
  assert.equal(board.nextId, 6);
  assert.equal(board.updatedAt, "2026-12-20T03:00:00.000Z");
  assert.deepEqual(
    board.rows.map(({ updatedAt, ...row }) => row),
    [
      {
        id: 2,
        subject: "beta: queued",
        status: "pending",
        description: "next",
        owner: "team",
        metadata: { priority: "high" },
      },
      {
        id: 5,
        subject: "gamma: active",
        status: "pending",
        description: "",
        owner: "",
        metadata: {},
      },
    ],
  );
  assert.ok(board.rows.every((row) => row.updatedAt === "2026-12-20T00:02:00.000Z"));

  const lowNext = boardFromPiSnapshot({ ...snapshot, data: { ...snapshot.data, nextId: 1 } });
  assert.equal(lowNext.nextId, 6);
});

test("Pi snapshot validation rejects malformed tasks", () => {
  const base = { data: { tasks: [{ id: 1, subject: "a: b", status: "pending" }], nextId: 2 } };
  assert.equal(boardFromPiSnapshot(base).rows.length, 1);
  assert.throws(
    () => boardFromPiSnapshot({ data: { tasks: [{ id: 1, subject: "a: b", status: "pending" }, { id: 1, subject: "c: d", status: "pending" }] } }),
    /duplicate task id 1/,
  );
  assert.throws(
    () => boardFromPiSnapshot({ data: { tasks: [{ id: 0, subject: "a: b", status: "pending" }] } }),
    /id must be a positive integer/,
  );
  assert.throws(
    () => boardFromPiSnapshot({ data: { tasks: [{ id: 1, subject: " ", status: "pending" }] } }),
    /subject must be a non-empty string/,
  );
  assert.throws(() => boardFromPiSnapshot({ data: {} }), /data.tasks must be an array/);
});

test("restorePiSessionJsonl round-trips board through a Pi-loadable snapshot", () => {
  const exampleText = readFileSync(fixturePath, "utf8");
  const board = boardFromPiSessionText(exampleText, { now: "2026-12-20T06:00:00.000Z" });
  const jsonl = restorePiSessionJsonl(board, {
    now: "2026-12-20T07:00:00.000Z",
    cwd: "/tmp/example-cwd",
    sessionId: "00000000-0000-4000-8000-000000000001",
  });
  const lines = jsonl.trimEnd().split("\n");
  assert.equal(lines.length, 2);
  const [header, entry] = lines.map((line) => JSON.parse(line));
  assert.deepEqual(header, {
    type: "session",
    version: 3,
    id: "00000000-0000-4000-8000-000000000001",
    timestamp: "2026-12-20T07:00:00.000Z",
    cwd: "/tmp/example-cwd",
  });
  assert.equal(entry.type, "custom");
  assert.equal(entry.customType, "rpiv-todo-state");
  assert.equal(entry.timestamp, "2026-12-20T07:00:00.000Z");
  assert.equal(entry.data.action, "restore");
  assert.deepEqual(entry.data.params, {});
  assert.equal(entry.data.nextId, board.nextId);

  const restoredBoard = boardFromPiSessionText(jsonl, { now: "2026-12-20T08:00:00.000Z" });
  assert.equal(restoredBoard.nextId, board.nextId);
  assert.deepEqual(boardToPiTasks(restoredBoard), boardToPiTasks(board));
  assert.deepEqual(
    restoredBoard.rows.map(({ updatedAt, ...row }) => row),
    board.rows.map(({ updatedAt, ...row }) => row),
  );
});
