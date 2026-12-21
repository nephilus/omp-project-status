#!/usr/bin/env node
import {
  appendFileSync,
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const [mode, scratch, logDir, root] = process.argv.slice(2);
if (!mode || !scratch || !logDir || !root) {
  process.stderr.write("usage: checks.mjs <tool|command|migration|pilot|visual-proof> <scratch> <logDir> <root>\n");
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

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function queryHistory(dbPath) {
  if (!existsSync(dbPath)) return null;
  const db = new DatabaseSync(dbPath);
  try {
    return db
      .prepare(
        "SELECT id, ts, row_id, event, subject, description, status, metadata FROM history ORDER BY id ASC",
      )
      .all();
  } catch {
    return null;
  } finally {
    db.close();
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
  const toolHistoryDb = join(scratch, "tool-state", "board-history.db");
  const toolHistory = queryHistory(toolHistoryDb);
  writeJson(join(logDir, "board-history-tool.json"), toolHistory ?? []);
  const toolHistoryMetadata = Array.isArray(toolHistory)
    ? toolHistory.map((entry) => {
        try {
          return JSON.parse(entry.metadata);
        } catch {
          return null;
        }
      })
    : [];
  check(
    "tool.history.db",
    existsSync(toolHistoryDb),
    `board-history.db beside board.json at ${toolHistoryDb}`,
  );
  check(
    "tool.history.rows",
    Array.isArray(toolHistory) &&
      toolHistory.length === 3 &&
      JSON.stringify(toolHistory.map((entry) => entry.event)) ===
        JSON.stringify(["create", "update", "delete"]) &&
      toolHistory.every((entry) => entry.row_id === 1) &&
      JSON.stringify(toolHistory.map((entry) => entry.subject)) ===
        JSON.stringify([
          "verify-project: initial state",
          "verify-project: blocked state",
          "verify-project: blocked state",
        ]) &&
      JSON.stringify(toolHistory.map((entry) => entry.status)) ===
        JSON.stringify(["pending", "blocked", "blocked"]) &&
      toolHistory.every((entry) => isoString(entry.ts)) &&
      toolHistoryMetadata.every((metadata) => metadata && typeof metadata === "object"),
    "one history row per tool mutation (create/update/delete) with row id 1 and recorded row state",
  );
  const pruneDb = join(scratch, "history-prune", "board-history.db");
  const pruneHistory = queryHistory(pruneDb);
  writeJson(join(logDir, "board-history-prune.json"), pruneHistory ?? []);
  check(
    "tool.history.prune.step",
    stepExit("history-prune-120") === 0,
    `expected history-prune-120 exit 0, got ${stepExit("history-prune-120")}`,
  );
  check(
    "tool.history.prune.120",
    existsSync(pruneDb) &&
      Array.isArray(pruneHistory) &&
      pruneHistory.length === 100 &&
      pruneHistory.every((entry, index) => entry.id === index + 21 && entry.row_id === index + 21) &&
      pruneHistory[0].subject === "prune: 21" &&
      pruneHistory[99].subject === "prune: 120",
    "120 mutations retain the newest 100 history rows (ids and row ids 21..120)",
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
  const commandHistoryDb = join(scratch, "command-state", "board-history.db");
  const commandHistory = queryHistory(commandHistoryDb);
  writeJson(join(logDir, "board-history-command.json"), commandHistory ?? []);
  check(
    "command.history.readonly",
    Array.isArray(commandHistory) &&
      commandHistory.length === 2 &&
      commandHistory.every((entry) => entry.event === "export") &&
      JSON.stringify(commandHistory.map((entry) => entry.row_id)) === JSON.stringify([1, 2]),
    "export-pi wrote 2 history rows and readonly /project-status did not append",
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

  const deletedLosslessPath = join(scratch, "migration", "deleted-lossless", "board.json");
  const deletedFilteredPath = join(scratch, "migration", "deleted-filtered", "board.json");
  const deletedRestoredPath = join(scratch, "migration", "pi-restored-deleted.jsonl");
  const deletedReexportPath = join(scratch, "migration", "deleted-reexport", "board.json");
  const deletedLossless = readJson(deletedLosslessPath);
  const deletedFiltered = readJson(deletedFilteredPath);
  const deletedReexport = readJson(deletedReexportPath);
  const deletedShowLog = readText(join(logDir, "migration-deleted-show.log"));
  const deletedExportLog = readText(join(logDir, "migration-deleted-export.log"));
  const deletedLosslessLog = readText(join(logDir, "migration-deleted-lossless.log"));
  const deletedRestoreLog = readText(join(logDir, "migration-deleted-restore.log"));
  for (const name of [
    "migration-deleted-lossless",
    "migration-deleted-export",
    "migration-deleted-show",
    "migration-deleted-restore",
    "migration-deleted-reexport",
  ]) {
    check(`migration.deleted.step.${name}`, stepExit(name) === 0, `expected exit 0, got ${stepExit(name)}`);
  }
  check(
    "migration.deleted.lossless",
    /Exported 4 rows/.test(deletedLosslessLog) &&
      deletedLossless &&
      deletedLossless.nextId === 18 &&
      JSON.stringify(deletedLossless.rows.map((row) => row.id)) === JSON.stringify([1, 2, 11, 12]) &&
      deletedLossless.rows[2].status === "deleted",
    "default export keeps deleted tombstones (4 rows, nextId=18)",
  );
  check(
    "migration.deleted.filtered",
    /Exported 2 rows/.test(deletedExportLog) &&
      /nextId=18/.test(deletedExportLog) &&
      deletedFiltered &&
      deletedFiltered.nextId === 18 &&
      JSON.stringify(deletedFiltered.rows.map((row) => row.id)) === JSON.stringify([1, 2]) &&
      deletedFiltered.rows.every((row) => row.status !== "deleted"),
    "--exclude-deleted omits tombstones and preserves ids and nextId",
  );
  check(
    "migration.deleted.show",
    /Project status board \(2 rows\)/.test(deletedShowLog) &&
      /#1 \[pending\] example: current state/.test(deletedShowLog) &&
      !/removed row/.test(deletedShowLog),
    "show displays only the two live rows",
  );
  let deletedEntry = null;
  if (existsSync(deletedRestoredPath)) {
    try {
      deletedEntry = JSON.parse(readFileSync(deletedRestoredPath, "utf8").trimEnd().split("\n")[1]);
    } catch {}
  }
  check(
    "migration.deleted.restore",
    /Restored 2 rows/.test(deletedRestoreLog) &&
      deletedEntry &&
      deletedEntry.customType === "rpiv-todo-state" &&
      JSON.stringify(deletedEntry.data.tasks.map((task) => task.id)) === JSON.stringify([1, 2]) &&
      deletedEntry.data.nextId === 18,
    "restore-pi emits only kept rows with nextId 18",
  );
  check(
    "migration.deleted.reexport",
    deletedReexport &&
      deletedReexport.nextId === 18 &&
      JSON.stringify(deletedReexport.rows.map((row) => row.id)) === JSON.stringify([1, 2]),
    "deleted-filtered board round-trips through restore-pi and re-export",
  );
  const migHistoryDb = join(scratch, "migration", "mig-state", "board-history.db");
  const migHistory = queryHistory(migHistoryDb);
  const migHistory2 = queryHistory(join(scratch, "migration", "mig-state2", "board-history.db"));
  writeJson(join(logDir, "board-history-migration.json"), migHistory ?? []);
  check(
    "migration.history.export",
    Array.isArray(migHistory) &&
      migHistory.length === 2 &&
      migHistory.every((entry) => entry.event === "export") &&
      JSON.stringify(migHistory.map((entry) => entry.row_id)) === JSON.stringify([1, 2]) &&
      JSON.stringify(JSON.parse(migHistory[0].metadata)) === JSON.stringify({ source: "example" }),
    "export-pi appends one history row per exported row and preserves metadata",
  );
  check(
    "migration.history.roundtrip",
    Array.isArray(migHistory) &&
      migHistory.length === 2 &&
      Array.isArray(migHistory2) &&
      migHistory2.length === 2 &&
      migHistory2.every((entry) => entry.event === "export") &&
      JSON.stringify(migHistory.map((entry) => entry.subject)) === JSON.stringify(migHistory2.map((entry) => entry.subject)),
    "history stays beside the original board and the re-exported board through restore/re-export",
  );
  check(
    "migration.history.deleted",
    (() => {
      const lossless = queryHistory(join(scratch, "migration", "deleted-lossless", "board-history.db"));
      const filtered = queryHistory(join(scratch, "migration", "deleted-filtered", "board-history.db"));
      return (
        Array.isArray(lossless) &&
        lossless.length === 4 &&
        Array.isArray(filtered) &&
        filtered.length === 2 &&
        filtered.every((entry) => entry.event === "export")
      );
    })(),
    "lossless export records 4 rows and --exclude-deleted records 2 rows",
  );
}

function checkPilot() {
  const p = join(scratch, "pilot");
  const agentDir = join(p, "home", ".omp", "profiles", "chief", "agent");
  const configPath = join(agentDir, "config.yml");
  const configText = readText(configPath);
  const desiredPath = join(p, "config-desired.yml");
  const desiredText = readText(desiredPath);
  for (const name of [
    "pilot-stage",
    "pilot-stage-backup",
    "pilot-stage-idempotent",
    "pilot-launcher",
    "pilot-omp-profile-tool",
  ]) {
    check(`pilot.step.${name}`, stepExit(name) === 0, `expected exit 0, got ${stepExit(name)}`);
  }
  check(
    "pilot.refuse.no-target",
    stepExit("pilot-refuse-no-target") === 2,
    `staging without --target-home/--profile-dir must exit 2, got ${stepExit("pilot-refuse-no-target")}`,
  );
  check(
    "pilot.refuse.no-target.message",
    /Refusing to write without --target-home or --profile-dir/.test(
      readText(join(logDir, "pilot-refuse-no-target.log")),
    ),
    "refusal names missing explicit target",
  );
  check(
    "pilot.refuse.untouched-home",
    existsSync(join(p, "untouched-home")) &&
      readdirSync(join(p, "untouched-home")).length === 0,
    "HOME passed to the script stays untouched",
  );
  check(
    "pilot.refuse.root",
    stepExit("pilot-refuse-root") === 1 &&
      /Refusing to stage a profile with --target-home \//.test(
        readText(join(logDir, "pilot-refuse-root.log")),
      ),
    "staging --target-home / is refused",
  );
  check(
    "pilot.config.mode",
    existsSync(configPath) &&
      modeOf(configPath) === 0o600 &&
      modeOf(agentDir) === 0o700,
    `config mode ${existsSync(configPath) ? modeOf(configPath).toString(8) : "missing"}, agent dir ${existsSync(agentDir) ? modeOf(agentDir).toString(8) : "missing"}`,
  );
  check(
    "pilot.config.content",
    /^modelRoles:\n  default: litellm\/deepseek-flash:high$/m.test(configText) &&
      /^compaction:\n  enabled: true\n  thresholdTokens: 225000\n  keepRecentTokens: 20000\n  autoContinue: false\n  asyncEnabled: false\n  idleEnabled: false\n  midTurnEnabled: true$/m.test(configText) &&
      /^memory:\n  backend: off$/m.test(configText) &&
      !/reserveTokens:/.test(configText),
    "config has Chief model, compaction mapping, and memory off without omp reserveTokens trap",
  );
  const stagedEntries = readText(join(p, "agent-after-stage.txt"))
    .split("\n")
    .filter(Boolean);
  check(
    "pilot.config.no-worker-extras",
    JSON.stringify(stagedEntries) === JSON.stringify(["config.yml"]) &&
      !existsSync(join(agentDir, "mcp.json")) &&
      !existsSync(join(agentDir, "models.yml")),
    `staged agent dir entries: ${stagedEntries.join(", ") || "missing"}`,
  );
  const backups = existsSync(agentDir)
    ? readdirSync(agentDir).filter((name) => /^config\.yml\.bak-/.test(name))
    : [];
  check(
    "pilot.backup.made",
    backups.length === 1 &&
      readFileSync(join(agentDir, backups[0]), "utf8").includes("# local drift before restage") &&
      configText === desiredText,
    `backup file count ${backups.length}; config restored to desired content`,
  );
  check(
    "pilot.idempotent.unchanged",
    /^unchanged /m.test(readText(join(logDir, "pilot-stage-idempotent.log"))),
    "second identical staging run reports unchanged",
  );
  check(
    "pilot.launcher.args",
    /argv=--profile chief --version/.test(readText(join(p, "launcher.log"))) &&
      /NONO_NO_PROXY=1/.test(readText(join(p, "launcher.log"))),
    "launcher runs profile chief with NONO_NO_PROXY=1",
  );
  check(
    "pilot.launcher.default-binary",
    /\/usr\/sbin\/omp/.test(readText(join(root, "pilot", "omp-chief"))) &&
      /--profile "\$profile"/.test(readText(join(root, "pilot", "omp-chief"))),
    "launcher defaults to /usr/sbin/omp and passes --profile",
  );
  const board = readJson(join(p, "state", "board.json"));
  const mockLog = readText(join(p, "mock-provider.log"));
  check(
    "pilot.profile-extension.tool",
    board &&
      board.version === 1 &&
      board.nextId === 2 &&
      board.rows.length === 1 &&
      board.rows[0].id === 1 &&
      board.rows[0].subject === "pilot-profile: ready" &&
      board.rows[0].description === "auto-loaded from chief profile extensions" &&
      /"toolResult"/.test(mockLog) &&
      /Created row\./.test(mockLog),
    "real omp --profile chief discovered extensions/omp-project-status.js and ran project_status",
  );
  const pilotHistory = queryHistory(join(p, "state", "board-history.db"));
  check(
    "pilot.history.rows",
    Array.isArray(pilotHistory) &&
      pilotHistory.length === 1 &&
      pilotHistory[0].event === "create" &&
      pilotHistory[0].row_id === 1 &&
      pilotHistory[0].subject === "pilot-profile: ready",
    "real omp profile tool mutation appended history beside the pilot board.json",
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
else if (mode === "pilot") checkPilot();
else if (mode === "visual-proof") checkVisual();
else {
  process.stderr.write(`checks.mjs: unknown mode ${mode}\n`);
  process.exit(2);
}

process.stdout.write(`ASSERTIONS: ${passes} passed, ${failures} failed\n`);
process.exit(failures > 0 ? 1 : 0);
