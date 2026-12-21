import { existsSync, watch as nodeWatch } from "node:fs";
import { dirname } from "node:path";
import { resolveBoardPath, readBoard } from "../../src/board.js";

export const HIDDEN_ROW_STATUSES = Object.freeze(["deleted", "archived"]);
export const DEFAULT_PANEL_WIDTH = 42;
export const MIN_CONTENT_WIDTH = 4;
export const DEFAULT_POLL_INTERVAL_MS = 250;
export const EMPTY_MESSAGE = "No active rows.";
export const UNAVAILABLE_MESSAGE = "Project status unavailable";

function nonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

/**
 * A row is shown when it is still an ongoing project row. Deleted and archived
 * rows (by status or metadata flag) are omitted; all other statuses, including
 * pending, active, blocked, and custom names, remain visible in board order.
 */
export function isDisplayableRow(row) {
  if (row === null || typeof row !== "object" || Array.isArray(row)) return false;
  const status = typeof row.status === "string" ? row.status.trim().toLowerCase() : "";
  if (!status || HIDDEN_ROW_STATUSES.includes(status)) return false;
  if (row.metadata && typeof row.metadata === "object" && !Array.isArray(row.metadata)) {
    if (row.metadata.deleted === true || row.metadata.archived === true) return false;
  }
  return true;
}

export function visibleRows(rows) {
  if (!Array.isArray(rows)) return [];
  return rows.filter(isDisplayableRow);
}

export function compactSubject(value) {
  const text = String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return text || "(untitled)";
}

export function contentWidth(width = DEFAULT_PANEL_WIDTH) {
  const numeric = Number(width);
  const columns = Number.isFinite(numeric) && numeric > 0 ? Math.floor(numeric) : DEFAULT_PANEL_WIDTH;
  return Math.max(MIN_CONTENT_WIDTH, columns - 2);
}

export function truncateLine(value, maxWidth) {
  const text = String(value ?? "");
  const width = Math.max(1, Math.floor(Number(maxWidth) || 1));
  const characters = Array.from(text);
  if (characters.length <= width) return text;
  if (width === 1) return "…";
  return `${characters.slice(0, width - 1).join("")}…`;
}

/**
 * Wraps text at word boundaries to fit maxWidth columns. Embedded newlines,
 * tabs, and control characters collapse to single spaces first. Words are
 * preserved in order; a word longer than maxWidth alone is split into
 * maxWidth-sized chunks. Lines never carry leading/trailing spaces and no
 * characters are dropped.
 */
export function wrapLine(value, maxWidth) {
  const width = Math.max(1, Math.floor(Number(maxWidth) || 1));
  const text = String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!text) return [];
  const lines = [];
  let current = "";
  let currentLength = 0;
  const flush = () => {
    if (currentLength > 0) {
      lines.push(current);
      current = "";
      currentLength = 0;
    }
  };
  for (const word of text.split(" ")) {
    const characters = Array.from(word);
    if (characters.length <= width) {
      const needed = currentLength === 0 ? characters.length : currentLength + 1 + characters.length;
      if (needed <= width) {
        current = currentLength === 0 ? characters.join("") : `${current} ${characters.join("")}`;
        currentLength = needed;
      } else {
        flush();
        current = characters.join("");
        currentLength = characters.length;
      }
      continue;
    }
    // Only an unbreakable token wider than the pane is split by characters.
    flush();
    let index = 0;
    while (characters.length - index > width) {
      lines.push(characters.slice(index, index + width).join(""));
      index += width;
    }
    const remainder = characters.slice(index);
    current = remainder.join("");
    currentLength = remainder.length;
  }
  flush();
  return lines;
}

function malformedDetail(error) {
  if (error && typeof error === "object" && error.code === "ENOENT") return null;
  const message = String(error?.message ?? "");
  if (typeof error?.code === "string" && error.code !== "ENOENT" && !/^(EACCES|EPERM)$/.test(error.code)) {
    return "Board file is unreadable.";
  }
  if (/Invalid|empty/i.test(message)) return "Board file is malformed.";
  return "Board file is unreadable.";
}

/**
 * Reads the shared board through the canonical resolver and returns a small,
 * safe render snapshot. Missing files and empty boards are empty; malformed
 * files/config are reported as an unavailable view rather than throwing.
 */
export function readStatusSnapshot(options = {}) {
  const env = options.env ?? process.env;
  const cwd = options.cwd;

  let boardPath;
  try {
    boardPath = resolveBoardPath({ env, cwd, boardPath: options.boardPath });
  } catch {
    return {
      kind: "error",
      boardPath: null,
      rows: [],
      message: UNAVAILABLE_MESSAGE,
      detail: "Board config is invalid.",
    };
  }

  let board;
  try {
    board = readBoard(boardPath);
  } catch (error) {
    if (error && typeof error === "object" && error.code === "ENOENT") {
      return {
        kind: "empty",
        boardPath,
        rows: [],
        message: EMPTY_MESSAGE,
        detail: null,
      };
    }
    return {
      kind: "error",
      boardPath,
      rows: [],
      message: UNAVAILABLE_MESSAGE,
      detail: malformedDetail(error),
    };
  }

  const rows = visibleRows(board.rows).map((row) => ({
    id: row.id,
    subject: row.subject,
    status: row.status,
  }));

  if (rows.length === 0) {
    return {
      kind: "empty",
      boardPath,
      rows: [],
      message: EMPTY_MESSAGE,
      detail: null,
    };
  }

  return {
    kind: "rows",
    boardPath,
    rows,
    message: null,
    detail: null,
  };
}

export function sameSnapshot(left, right) {
  if (!left || !right) return false;
  if (
    left.kind !== right.kind ||
    left.boardPath !== right.boardPath ||
    left.message !== right.message ||
    left.detail !== right.detail ||
    left.rows.length !== right.rows.length
  ) {
    return false;
  }
  for (let index = 0; index < left.rows.length; index += 1) {
    const a = left.rows[index];
    const b = right.rows[index];
    if (a.id !== b.id || a.subject !== b.subject || a.status !== b.status) return false;
  }
  return true;
}

/**
 * Body lines for a snapshot. Row subjects wrap at word boundaries to the
 * content width and are separated by one blank line per project block. Empty
 * and error messages wrap too so no content is truncated away.
 */
export function statusLines(snapshot, width = DEFAULT_PANEL_WIDTH) {
  const maxWidth = contentWidth(width);
  if (!snapshot || typeof snapshot !== "object") {
    return wrapLine(UNAVAILABLE_MESSAGE, maxWidth);
  }
  if (snapshot.kind === "rows") {
    const rows = Array.isArray(snapshot.rows) ? snapshot.rows : [];
    const lines = [];
    for (const row of rows) {
      const block = wrapLine(compactSubject(row?.subject), maxWidth);
      if (block.length === 0) continue;
      if (lines.length > 0) lines.push("");
      lines.push(...block);
    }
    return lines.length > 0 ? lines : wrapLine(EMPTY_MESSAGE, maxWidth);
  }
  if (snapshot.kind === "empty") {
    const lines = wrapLine(snapshot.message || EMPTY_MESSAGE, maxWidth);
    return lines.length > 0 ? lines : wrapLine(EMPTY_MESSAGE, maxWidth);
  }
  const lines = wrapLine(snapshot.message || UNAVAILABLE_MESSAGE, maxWidth);
  if (nonEmptyString(snapshot.detail)) lines.push(...wrapLine(snapshot.detail, maxWidth));
  return lines;
}

/**
 * Watches the resolved board directory so create/change/rename/delete events
 * refresh promptly. A light poll retries directory discovery (including a
 * missing parent directory) and acts as a cross-platform fallback. Atomic
 * board writes replace the file via rename, so watching the directory covers
 * inode replacement as well as ordinary writes.
 */
export function startStatusWatcher(options = {}) {
  const onChange = options.onChange;
  if (typeof onChange !== "function") {
    throw new TypeError("startStatusWatcher requires an onChange callback");
  }
  const env = options.env ?? process.env;
  const cwd = options.cwd;
  const explicitBoardPath = options.boardPath;
  const debounceMs = Number.isFinite(Number(options.debounceMs))
    ? Math.max(0, Number(options.debounceMs))
    : 30;
  const pollIntervalMs = Number.isFinite(Number(options.pollIntervalMs))
    ? Math.max(10, Number(options.pollIntervalMs))
    : DEFAULT_POLL_INTERVAL_MS;
  const fsWatch = typeof options.watchImpl === "function" ? options.watchImpl : nodeWatch;
  const exists = typeof options.existsSync === "function" ? options.existsSync : existsSync;

  let disposed = false;
  let debounceTimer;
  let dirWatcher;
  let watchedDir = null;

  const schedule = () => {
    if (disposed || debounceTimer) return;
    debounceTimer = setTimeout(() => {
      debounceTimer = undefined;
      if (disposed) return;
      try {
        onChange();
      } catch {
        // A render callback must not tear down the watcher.
      }
    }, debounceMs);
    debounceTimer.unref?.();
  };

  const closeDirWatcher = () => {
    if (dirWatcher) {
      try {
        dirWatcher.close();
      } catch {}
    }
    dirWatcher = undefined;
    watchedDir = null;
  };

  const resolveDir = () => {
    try {
      return dirname(resolveBoardPath({ env, cwd, boardPath: explicitBoardPath }));
    } catch {
      return null;
    }
  };

  const attach = () => {
    if (disposed) return;
    const dir = resolveDir();
    if (!dir) {
      closeDirWatcher();
      return;
    }
    if (watchedDir === dir && dirWatcher) return;
    closeDirWatcher();
    if (!exists(dir)) return;
    try {
      const next = fsWatch(dir, { persistent: false }, () => schedule());
      next?.on?.("error", () => {
        if (dirWatcher === next) closeDirWatcher();
      });
      dirWatcher = next;
      watchedDir = dir;
    } catch {
      dirWatcher = undefined;
      watchedDir = null;
    }
  };

  attach();
  const interval = setInterval(() => {
    if (disposed) return;
    attach();
    schedule();
  }, pollIntervalMs);
  interval.unref?.();

  return function stopStatusWatcher() {
    if (disposed) return;
    disposed = true;
    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = undefined;
    clearInterval(interval);
    closeDirWatcher();
  };
}
