#!/usr/bin/env node
import {
  appendFileSync,
  existsSync,
  readFileSync,
  statSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";

const [mode, scratch, logDir, root] = process.argv.slice(2);
if (!mode || !scratch || !logDir || !root) {
  process.stderr.write("usage: checks.mjs <tool|command|migration|visual-proof> <scratch> <logDir> <root>\n");
  process.exit(2);
}

const assertionsPath = join(logDir, "assertions.log");
let failures = 0;
let passes = 0;

function check(id, condition, detail) {
  const line = `${condition ? "PASS" : "FAIL"} ${id} ${detail}\n`;
  appendFileSync(assertionsPath, line);
  if (condition) passes += 1;
  else failures += 1;
  process.stdout.write(line);
}

function readText(path) {
  return existsSync(path) ? readFileSync(path, "utf8") : "";
}

function readJson(path) {
  const text = readText(path);
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function stepExits() {
  const text = readText(join(logDir, "steps.tsv"));
  const map = new Map();
  for (const line of text.split("\n")) {
    if (!line.trim() || line.startsWith("timestamp\t")) continue;
    const parts = line.split("\t");
    if (parts.length >= 4) {
      map.set(parts[1], Number(parts[2]));
    }
  }
  return map;
}

function stepExit(name) {
  return stepExits().get(name);
}

function collectStrings(value, out = []) {
  if (typeof value === "string") {
    out.push(value);
  } else if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, out);
  } else if (value && typeof value === "object") {
    for (const item of Object.values(value)) collectStrings(item, out);
  }
  return out;
}

function rpcStrings() {
  const strings = [];
  for (const line of readText(join(logDir, "rpc-output.log")).split("\n")) {
    if (!line.trim()) continue;
    strings.push(line);
    try {
      collectStrings(JSON.parse(line), strings);
    } catch {}
  }
  return strings;
}

function isoString(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

function modeOf(path) {
  return statSync(path).mode & 0o777;
}

function checkTool() {
  const boardPath = join(scratch, "tool-state", "board.json");
  const afterUpsert = readJson(join(logDir, "board-after-upsert.json"));
  const afterUpdate = readJson(join(logDir, "board-after-update.json"));
  const afterDelete = readJson(join(logDir, "board-after-delete.json"));
  const upsertLog = readText(join(logDir, "omp-upsert.log"));
  const listLog = readText(join(logDir, "omp-list.log"));
  const updateLog = readText(join(logDir, "omp-update.log"));
  const deleteLog = readText(join(logDir, "omp-delete.log"));
  const mockLog = readText(join(scratch, "mock-provider.log"));

  for (const name of ["omp-upsert", "omp-list", "omp-update", "omp-delete"]) {
    check(`tool.step.${name}`, stepExit(name) === 0, `expected exit 0, got ${stepExit(name)}`);
  }
  check(
    "tool.upsert.output",
    /Created row\./.test(upsertLog) &&
      /#1 \[pending\] verify-project: initial state/.test(upsertLog) &&
      /created by real omp extension tool call/.test(upsertLog) &&
      /MOCK_DONE/.test(upsertLog),
    "real omp print output contains extension tool result and mock completion",
  );
  check(
    "tool.list.output",
    /Project status board \(1 row\)/.test(listLog) &&
      /#1 \[pending\] verify-project: initial state/.test(listLog) &&
      /verify-project: initial state/.test(listLog),
    "real omp list output shows the persisted row",
  );
  check(
    "tool.update.output",
    /Updated row\./.test(updateLog) &&
      /#1 \[blocked\] verify-project: blocked state/.test(updateLog) &&
      /updated by real omp extension tool call/.test(updateLog),
    "real omp update output shows edited row",
  );
  check(
    "tool.delete.output",
    /Deleted row\./.test(deleteLog) &&
      /#1 \[blocked\] verify-project: blocked state/.test(deleteLog) &&
      /0 rows remaining/.test(deleteLog),
    "real omp delete output shows removed row",
  );
  check(
    "tool.mock.provider.called",
    /"toolResult"/.test(mockLog) && /Created row\./.test(mockLog),
    "mock provider received omp toolResult from real tool execution",
  );

  check(
    "tool.upsert.board",
    afterUpsert &&
      afterUpsert.version === 1 &&
      afterUpsert.nextId === 2 &&
      afterUpsert.rows.length === 1 &&
      afterUpsert.rows[0].id === 1 &&
      afterUpsert.rows[0].subject === "verify-project: initial state" &&
      afterUpsert.rows[0].status === "pending" &&
      afterUpsert.rows[0].description === "created by real omp extension tool call" &&
      afterUpsert.rows[0].owner === "owner-verify" &&
      isoString(afterUpsert.rows[0].updatedAt),
    "board-after-upsert.json matches expected canonical row",
  );
  check(
    "tool.update.board",
    afterUpdate &&
      afterUpdate.nextId === 2 &&
      afterUpdate.rows.length === 1 &&
      afterUpdate.rows[0].id === 1 &&
      afterUpdate.rows[0].subject === "verify-project: blocked state" &&
      afterUpdate.rows[0].status === "blocked" &&
      afterUpdate.rows[0].description === "updated by real omp extension tool call" &&
      afterUpdate.rows[0].owner === "owner-verify",
    "board-after-update.json preserves owner and nextId while updating fields",
  );
  check(
    "tool.delete.board",
    afterDelete &&
      afterDelete.version === 1 &&
      afterDelete.nextId === 2 &&
      afterDelete.rows.length === 0,
    "board-after-delete.json has no rows and keeps nextId",
  );
  check(
    "tool.file.mode.0600",
    existsSync(boardPath) && modeOf(boardPath) === 0o600,
    `board file mode ${existsSync(boardPath) ? modeOf(boardPath).toString(8) : "missing"}`,
  );
  check(
    "tool.parent.mode.0700",
    existsSync(dirname(boardPath)) && modeOf(dirname(boardPath)) === 0o700,
    `board dir mode ${existsSync(dirname(boardPath)) ? modeOf(dirname(boardPath)).toString(8) : "missing"}`,
  );
  const profileDir = join(scratch, "tool-home", ".omp", "profiles", "omp-project-status-verify-tool");
  check(
    "tool.isolated.profile",
    existsSync(profileDir),
    `isolated profile state at ${profileDir}`,
  );
}

function checkCommand() {
  const strings = rpcStrings();
  const combined = strings.join("\n");
  const boardPath = join(scratch, "command-state", "command-board.json");
  check("command.step", stepExit("rpc-command") === 0, `expected rpc-drive exit 0, got ${stepExit("rpc-command")}`);
  check(
    "command.registered",
    /project-status/.test(combined),
    "RPC output names project-status command",
  );
  check(
    "command.notify.output",
    combined.includes("Project status board (2 rows)") &&
      combined.includes("#1 [pending] example: current state") &&
      combined.includes(`Board: ${boardPath}`),
    "RPC notify event contains rendered board with both rows and board path",
  );
  check(
    "command.prompt.result",
    readText(join(logDir, "rpc-output.log")).includes('"prompt_result"'),
    "RPC mode returned prompt_result",
  );
}

function checkMigration() {
  const boardPath = join(scratch, "migration", "mig-state", "board.json");
  const board2Path = join(scratch, "migration", "mig-state2", "board.json");
  const restoredPath = join(scratch, "migration", "pi-restored.jsonl");
  const board = readJson(boardPath);
  const board2 = readJson(board2Path);
  const showLog = readText(join(logDir, "migration-show.log"));
  const exportLog = readText(join(logDir, "migration-export.log"));
  const restoreLog = readText(join(logDir, "migration-restore.log"));
  const errorLog = readText(join(logDir, "migration-no-snapshot.log"));

  for (const name of ["migration-export", "migration-show", "migration-restore", "migration-reexport"]) {
    check(`migration.step.${name}`, stepExit(name) === 0, `expected exit 0, got ${stepExit(name)}`);
  }
  check(
    "migration.error.step",
    stepExit("migration-no-snapshot") === 1,
    `expected exit 1 for empty Pi session, got ${stepExit("migration-no-snapshot")}`,
  );
  check(
    "migration.export.output",
    /Exported 2 rows/.test(exportLog) && /nextId=3/.test(exportLog),
    "export-pi summary reports 2 rows and nextId=3",
  );
  check(
    "migration.show.output",
    /Project status board \(2 rows\)/.test(showLog) &&
      /#1 \[pending\] example: current state/.test(showLog) &&
      /#2 \[pending\] other: queued/.test(showLog),
    "show prints both exported rows",
  );
  check(
    "migration.board",
    board &&
      board.version === 1 &&
      board.nextId === 3 &&
      board.rows.length === 2 &&
      board.rows[0].id === 1 &&
      board.rows[0].subject === "example: current state" &&
      board.rows[0].description === "Waiting on review; next step is to merge after checks pass." &&
      board.rows[0].metadata.source === "example" &&
      board.rows[1].id === 2 &&
      board.rows[1].subject === "other: queued" &&
      board.rows[1].owner === "team",
    "exported board preserves tasks, metadata, and nextId from latest snapshot",
  );
  check(
    "migration.board.modes",
    existsSync(boardPath) &&
      modeOf(boardPath) === 0o600 &&
      modeOf(dirname(boardPath)) === 0o700,
    "exported board file 0600 in new 0700 parent",
  );
  check(
    "migration.restore.output",
    /Restored 2 rows/.test(restoreLog) && /nextId=3/.test(restoreLog),
    "restore-pi summary reports 2 rows and nextId=3",
  );
  let restoredLines = [];
  let header = null;
  let entry = null;
  if (existsSync(restoredPath)) {
    restoredLines = readFileSync(restoredPath, "utf8").trimEnd().split("\n");
    try {
      header = JSON.parse(restoredLines[0]);
      entry = JSON.parse(restoredLines[1]);
    } catch {}
  }
  check(
    "migration.restore.session",
    restoredLines.length === 2 &&
      header &&
      header.type === "session" &&
      header.version === 3 &&
      entry &&
      entry.type === "custom" &&
      entry.customType === "rpiv-todo-state" &&
      entry.data &&
      entry.data.action === "restore" &&
      Array.isArray(entry.data.tasks) &&
      entry.data.tasks.length === 2 &&
      entry.data.nextId === 3 &&
      entry.data.tasks[0].subject === "example: current state" &&
      entry.data.tasks[0].metadata.source === "example",
    "restored JSONL has Pi session header and rpiv-todo-state entry",
  );
  check(
    "migration.restore.mode",
    existsSync(restoredPath) && modeOf(restoredPath) === 0o600,
    `restored session mode ${existsSync(restoredPath) ? modeOf(restoredPath).toString(8) : "missing"}`,
  );
  const stripUpdatedAt = (value) =>
    value && Array.isArray(value.rows)
      ? value.rows.map(({ updatedAt, ...row }) => row)
      : null;
  check(
    "migration.roundtrip.board",
    board &&
      board2 &&
      board2.nextId === board.nextId &&
      JSON.stringify(stripUpdatedAt(board2)) === JSON.stringify(stripUpdatedAt(board)),
    "re-exported board preserves rows and nextId through Pi snapshot round-trip",
  );
  check(
    "migration.error.message",
    /No rpiv-todo-state snapshot found/.test(errorLog),
    "empty Pi session error is explicit",
  );
}

function checkVisual() {
  const visualDir = join(root, "verification", "artifacts", process.env.VERIFY_RUN_ID || basename(dirname(logDir)), "visual-proof");
  const pngPath = join(visualDir, "verify-drive.png");
  const indexPath = join(visualDir, "index.md");
  const summaryPath = join(logDir, "summary.txt");
  let magic = "";
  let size = 0;
  if (existsSync(pngPath)) {
    const bytes = readFileSync(pngPath);
    size = bytes.length;
    magic = bytes.subarray(0, 8).toString("hex");
  }
  check("visual.capture.step", stepExit("visual-capture") === 0, `capture-proof exit ${stepExit("visual-capture")}`);
  check("visual.summary", existsSync(summaryPath) && statSync(summaryPath).size > 500, `summary size ${existsSync(summaryPath) ? statSync(summaryPath).size : 0}`);
  check("visual.png", existsSync(pngPath) && size > 5000 && magic === "89504e470d0a1a0a", `png size ${size}, magic ${magic}`);
  check("visual.index", existsSync(indexPath) && /capture command/i.test(readText(indexPath)), "visual-proof/index.md documents capture");
}

if (mode === "tool") checkTool();
else if (mode === "command") checkCommand();
else if (mode === "migration") checkMigration();
else if (mode === "visual-proof") checkVisual();
else {
  process.stderr.write(`checks.mjs: unknown mode ${mode}\n`);
  process.exit(2);
}

process.stdout.write(`ASSERTIONS: ${passes} passed, ${failures} failed\n`);
process.exit(failures > 0 ? 1 : 0);
