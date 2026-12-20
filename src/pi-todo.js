import { randomBytes, randomUUID } from "node:crypto";
import { BOARD_VERSION, emptyBoard, normalizeBoard } from "./board.js";

export const PI_TODO_CUSTOM_TYPE = "rpiv-todo-state";

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function nonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function validTimestamp(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value)) ? value : null;
}

export function parsePiSessionJsonl(text) {
  const entries = [];
  const lines = String(text).split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!line.trim()) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch (error) {
      throw new Error(`Invalid JSON in Pi session at line ${i + 1}: ${error.message}`);
    }
    if (!isPlainObject(parsed)) {
      throw new Error(`Invalid Pi session entry at line ${i + 1}: expected an object`);
    }
    entries.push(parsed);
  }
  return entries;
}

export function extractLatestRpivTodoSnapshot(input) {
  const entries = typeof input === "string" ? parsePiSessionJsonl(input) : input;
  if (!Array.isArray(entries)) {
    throw new Error("Pi session entries must be an array or JSONL text");
  }
  let latest = null;
  for (const entry of entries) {
    if (
      isPlainObject(entry) &&
      entry.type === "custom" &&
      entry.customType === PI_TODO_CUSTOM_TYPE &&
      isPlainObject(entry.data) &&
      Array.isArray(entry.data.tasks)
    ) {
      latest = entry;
    }
  }
  if (latest === null) {
    throw new Error(`No ${PI_TODO_CUSTOM_TYPE} snapshot found in Pi session`);
  }
  return latest;
}

function normalizePiTask(raw, index, source) {
  if (!isPlainObject(raw)) {
    throw new Error(`Invalid Pi task ${index} in ${source}: expected an object`);
  }
  if (!Number.isInteger(raw.id) || raw.id < 1) {
    throw new Error(`Invalid Pi task ${index} in ${source}: id must be a positive integer`);
  }
  if (!nonEmptyString(raw.subject)) {
    throw new Error(`Invalid Pi task ${index} in ${source}: subject must be a non-empty string`);
  }
  if (!nonEmptyString(raw.status)) {
    throw new Error(`Invalid Pi task ${index} in ${source}: status must be a non-empty string`);
  }
  if (raw.description !== undefined && typeof raw.description !== "string") {
    throw new Error(`Invalid Pi task ${index} in ${source}: description must be a string`);
  }
  if (raw.owner !== undefined && typeof raw.owner !== "string") {
    throw new Error(`Invalid Pi task ${index} in ${source}: owner must be a string`);
  }
  if (raw.metadata !== undefined && !isPlainObject(raw.metadata)) {
    throw new Error(`Invalid Pi task ${index} in ${source}: metadata must be an object`);
  }
  return {
    id: raw.id,
    subject: raw.subject.trim(),
    status: raw.status.trim(),
    description: raw.description ?? "",
    owner: raw.owner ?? "",
    metadata: raw.metadata ? { ...raw.metadata } : {},
  };
}

export function boardFromPiSnapshot(snapshot, options = {}) {
  const now = options.now ?? new Date().toISOString();
  if (!isPlainObject(snapshot) || !isPlainObject(snapshot.data) || !Array.isArray(snapshot.data.tasks)) {
    throw new Error(`Invalid ${PI_TODO_CUSTOM_TYPE} snapshot: data.tasks must be an array`);
  }
  const rowTimestamp = validTimestamp(snapshot.timestamp) ?? now;
  const tasks = snapshot.data.tasks.map((task, index) =>
    normalizePiTask(task, index, PI_TODO_CUSTOM_TYPE),
  );
  const seen = new Set();
  for (const task of tasks) {
    if (seen.has(task.id)) {
      throw new Error(`Invalid ${PI_TODO_CUSTOM_TYPE} snapshot: duplicate task id ${task.id}`);
    }
    seen.add(task.id);
  }
  const maxId = tasks.reduce((max, task) => Math.max(max, task.id), 0);
  const requestedNextId =
    Number.isInteger(snapshot.data.nextId) && snapshot.data.nextId > 0 ? snapshot.data.nextId : 1;
  const nextId = Math.max(requestedNextId, maxId + 1);
  const keptTasks = options.excludeDeleted
    ? tasks.filter((task) => task.status !== "deleted")
    : tasks;

  return {
    version: BOARD_VERSION,
    updatedAt: now,
    nextId,
    rows: keptTasks.map((task) => ({
      ...task,
      metadata: { ...task.metadata },
      updatedAt: rowTimestamp,
    })),
  };
}

export function boardFromPiSessionText(text, options = {}) {
  const snapshot = extractLatestRpivTodoSnapshot(text);
  return boardFromPiSnapshot(snapshot, options);
}

export function boardToPiTasks(board) {
  const normalized = normalizeBoard(board, "board");
  return normalized.rows.map((row) => ({
    id: row.id,
    subject: row.subject,
    status: row.status,
    description: row.description,
    owner: row.owner,
    metadata: { ...row.metadata },
  }));
}

export function restorePiSessionJsonl(board, options = {}) {
  const now = options.now ?? new Date().toISOString();
  const cwd = options.cwd ?? process.cwd();
  const sessionId = options.sessionId ?? randomUUID();
  const normalized = normalizeBoard(board, "board");
  const tasks = boardToPiTasks(normalized);

  const header = {
    type: "session",
    version: 3,
    id: sessionId,
    timestamp: now,
    cwd,
  };
  const entry = {
    type: "custom",
    id: randomBytes(4).toString("hex"),
    parentId: null,
    timestamp: now,
    customType: PI_TODO_CUSTOM_TYPE,
    data: {
      action: "restore",
      params: {},
      tasks,
      nextId: normalized.nextId,
    },
  };
  return `${JSON.stringify(header)}\n${JSON.stringify(entry)}\n`;
}

export function emptyBoardExport() {
  return emptyBoard();
}
