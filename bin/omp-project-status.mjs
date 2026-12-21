#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { atomicWriteFile, formatBoard, readBoard, resolveBoardPath, writeBoard } from "../src/board.js";
import { recordBoardHistory } from "../src/board-history.js";
import { boardFromPiSessionText, restorePiSessionJsonl } from "../src/pi-todo.js";

const USAGE = `usage:
  omp-project-status export-pi --session <pi-session.jsonl> [--out <board.json>] [--exclude-deleted]
  omp-project-status restore-pi [--board <board.json>] --out <pi-session.jsonl> [--cwd <dir>]
  omp-project-status show [--board <board.json>] [--json]

export-pi is lossless by default. --exclude-deleted omits rows whose status is
"deleted" (Pi tombstones) while preserving remaining ids and nextId.

Board path resolution: --board, then OMP_PROJECT_STATUS_BOARD, then
$XDG_CONFIG_HOME/omp-project-status/config.json (or ~/.config/...),
then $XDG_STATE_HOME/omp-project-status/board.json
(or ~/.local/state/omp-project-status/board.json).`;

class UsageError extends Error {}

function parseArgs(argv) {
  const command = argv[0];
  if (!command || command === "--help" || command === "-h") {
    return { command: "help", flags: {} };
  }
  if (!["export-pi", "restore-pi", "show"].includes(command)) {
    throw new UsageError(`Unknown command: ${command}`);
  }
  const allowed = {
    "export-pi": new Set(["session", "out", "exclude-deleted"]),
    "restore-pi": new Set(["board", "out", "cwd"]),
    show: new Set(["board", "json"]),
  }[command];
  const flags = {};
  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") return { command: "help", flags: {} };
    if (!arg.startsWith("--")) throw new UsageError(`Unexpected argument: ${arg}`);
    const eq = arg.indexOf("=");
    const name = eq >= 0 ? arg.slice(2, eq) : arg.slice(2);
    if (!allowed.has(name)) throw new UsageError(`Unknown option for ${command}: --${name}`);
    if (name === "json" || name === "exclude-deleted") {
      if (eq >= 0) throw new UsageError(`--${name} does not take a value`);
      flags[name] = true;
      continue;
    }
    let value;
    if (eq >= 0) {
      value = arg.slice(eq + 1);
    } else {
      value = argv[i + 1];
      if (value === undefined || value.startsWith("--")) {
        throw new UsageError(`Missing value for --${name}`);
      }
      i += 1;
    }
    if (!value) throw new UsageError(`Missing value for --${name}`);
    flags[name] = value;
  }
  return { command, flags };
}

function main(argv) {
  let parsed;
  try {
    parsed = parseArgs(argv);
  } catch (error) {
    if (error instanceof UsageError) {
      process.stderr.write(`error: ${error.message}\n\n${USAGE}\n`);
      return 2;
    }
    throw error;
  }

  if (parsed.command === "help") {
    process.stdout.write(`${USAGE}\n`);
    return 0;
  }

  try {
    const { command, flags } = parsed;
    if (command === "export-pi") {
      if (!flags.session) throw new UsageError("export-pi requires --session <pi-session.jsonl>");
      const sessionPath = resolve(flags.session);
      const outPath = flags.out ? resolve(flags.out) : resolveBoardPath();
      const text = readFileSync(sessionPath, "utf8");
      const board = boardFromPiSessionText(text, {
        excludeDeleted: Boolean(flags["exclude-deleted"]),
      });
      const written = writeBoard(outPath, board);
      const ts = new Date().toISOString();
      recordBoardHistory(
        outPath,
        written.rows.map((row) => ({
          ts,
          rowId: row.id,
          event: "export",
          subject: row.subject,
          description: row.description,
          status: row.status,
          metadata: row.metadata,
        })),
      );
      process.stdout.write(
        `Exported ${written.rows.length} rows from ${sessionPath} to ${outPath} (nextId=${written.nextId})\n`,
      );
      return 0;
    }

    if (command === "restore-pi") {
      if (!flags.out) throw new UsageError("restore-pi requires --out <pi-session.jsonl>");
      const boardPath = flags.board ? resolve(flags.board) : resolveBoardPath();
      const outPath = resolve(flags.out);
      const cwd = flags.cwd ? resolve(flags.cwd) : process.cwd();
      const board = readBoard(boardPath);
      const jsonl = restorePiSessionJsonl(board, { cwd });
      atomicWriteFile(outPath, jsonl);
      process.stdout.write(
        `Restored ${board.rows.length} rows from ${boardPath} to ${outPath} as a Pi session snapshot (nextId=${board.nextId})\n`,
      );
      return 0;
    }

    if (command === "show") {
      const boardPath = flags.board ? resolve(flags.board) : resolveBoardPath();
      const board = readBoard(boardPath);
      if (flags.json) {
        process.stdout.write(`${JSON.stringify(board, null, 2)}\n`);
      } else {
        process.stdout.write(`${formatBoard(board, { path: boardPath })}\n`);
      }
      return 0;
    }
  } catch (error) {
    if (error instanceof UsageError) {
      process.stderr.write(`error: ${error.message}\n\n${USAGE}\n`);
      return 2;
    }
    process.stderr.write(`error: ${error.message}\n`);
    return 1;
  }
  return 2;
}

process.exit(main(process.argv.slice(2)));
