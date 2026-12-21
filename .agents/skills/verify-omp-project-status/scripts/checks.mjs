#!/usr/bin/env node
import {
  appendFileSync,
  existsSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";

const [mode, scratch, logDir, root] = process.argv.slice(2);
if (!mode || !scratch || !logDir || !root) {
  process.stderr.write("usage: checks.mjs <tool|command|migration|pilot|opencode|opencode-tui|visual-proof> <scratch> <logDir> <root>\n");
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
}

function checkOpencode() {
  const oc = join(scratch, "opencode");
  const boardPath = join(oc, "state", "board.json");
  const configOpenCode = join(oc, "config", "opencode");
  const pluginPath = join(configOpenCode, "plugins", "omp-project-status.js");
  const helperDir = join(configOpenCode, "lib", "omp-project-status");
  const afterUpsert = readJson(join(logDir, "opencode-board-after-upsert.json"));
  const afterUpdate = readJson(join(logDir, "opencode-board-after-update.json"));
  const afterDelete = readJson(join(logDir, "opencode-board-after-delete.json"));
  const upsertLog = readText(join(logDir, "opencode-upsert.log"));
  const listLog = readText(join(logDir, "opencode-list.log"));
  const updateLog = readText(join(logDir, "opencode-update.log"));
  const deleteLog = readText(join(logDir, "opencode-delete.log"));
  const installLog = readText(join(logDir, "opencode-install.log"));
  const installIdemLog = readText(join(logDir, "opencode-install-idempotent.log"));
  const installedFiles = readText(join(logDir, "opencode-installed-files.txt"));
  const notifyLog = readText(join(logDir, "opencode-command-notify.log"));
  const fallbackLog = readText(join(logDir, "opencode-command-fallback.log"));
  const gateMissingLog = readText(join(logDir, "opencode-gate-missing.log"));
  const gateMismatchLog = readText(join(logDir, "opencode-gate-mismatch.log"));
  const gateMismatchCommandLog = readText(join(logDir, "opencode-gate-mismatch-command.log"));
  const gateRealEndedListLog = readText(join(logDir, "opencode-gate-real-ended-list.log"));
  const gateRealEndedUpsertLog = readText(join(logDir, "opencode-gate-real-ended-upsert.log"));
  const gateRealEndedDeleteLog = readText(join(logDir, "opencode-gate-real-ended-delete.log"));
  const gateRealEndedCommandLog = readText(join(logDir, "opencode-gate-real-ended-command.log"));
  const gateRealNexttaskLog = readText(join(logDir, "opencode-gate-real-nexttask-list.log"));
  const gateRealChiefLog = readText(join(logDir, "opencode-gate-real-chief-list.log"));
  const realEndedBefore = readText(join(oc, "real-ended-board-before.json"));
  const realEndedAfter = readText(join(oc, "real-ended-board.json"));
  const realChiefFixturePath = join(root, "examples", "chief-state-regression.example.json");
  const realChiefFixtureText = readText(realChiefFixturePath);
  const realChiefFixture = readJson(realChiefFixturePath);
  const uninstallLog = readText(join(logDir, "opencode-uninstall.log"));
  const uninstallIdemLog = readText(join(logDir, "opencode-uninstall-idempotent.log"));
  const commandBoardPath = join(oc, "command-board.json");
  const runtimeStepExit = stepExit("opencode-real-runtime");
  const runtimeLog = readText(join(logDir, "opencode-real-runtime.log"));
  const runtimeServerLog = readText(join(logDir, "opencode-real-runtime-server.log"));

  for (const name of [
    "opencode-install",
    "opencode-install-idempotent",
    "opencode-upsert",
    "opencode-list",
    "opencode-update",
    "opencode-command-board-export",
    "opencode-command-notify",
    "opencode-command-fallback",
    "opencode-delete",
    "opencode-error-unknown",
    "opencode-error-delete-missing",
    "opencode-error-subject",
    "opencode-error-invalid-json",
    "opencode-error-invalid-row",
    "opencode-gate-missing",
    "opencode-gate-mismatch",
    "opencode-gate-mismatch-command",
    "opencode-gate-real-ended-list",
    "opencode-gate-real-ended-upsert",
    "opencode-gate-real-ended-delete",
    "opencode-gate-real-ended-command",
    "opencode-gate-real-nexttask-list",
    "opencode-gate-real-chief-list",
    "opencode-uninstall",
    "opencode-uninstall-idempotent",
  ]) {
    check(`opencode.step.${name}`, stepExit(name) === 0, `expected exit 0, got ${stepExit(name)}`);
  }

  check(
    "opencode.plugin.registration",
    /PLUGIN_ID omp-project-status/.test(upsertLog) &&
      /REGISTERED tool=project_status command=project-status/.test(upsertLog),
    "installed OpenCode plugin registered project_status tool and project-status command",
  );
  check(
    "opencode.install.layout",
    /created .*plugins\/omp-project-status\.js/.test(installLog) &&
      /created .*lib\/omp-project-status\/board\.js/.test(installLog) &&
      /created .*lib\/omp-project-status\/board-actions\.js/.test(installLog) &&
      installedFiles.includes("./plugins/omp-project-status.js") &&
      installedFiles.includes("./lib/omp-project-status/board.js") &&
      installedFiles.includes("./lib/omp-project-status/board-actions.js"),
    "install copied plugin and shared board helper into temp config dir",
  );
  check(
    "opencode.install.idempotent",
    /unchanged .*plugins\/omp-project-status\.js/.test(installIdemLog) &&
      /unchanged .*lib\/omp-project-status\/board\.js/.test(installIdemLog) &&
      /unchanged .*lib\/omp-project-status\/board-actions\.js/.test(installIdemLog),
    "second install run reported unchanged files",
  );
  check(
    "opencode.upsert.output",
    /PLUGIN_ID omp-project-status/.test(upsertLog) &&
      /Created row\./.test(upsertLog) &&
      /#1 \[pending\] verify-opencode: initial state/.test(upsertLog) &&
      /created by installed OpenCode board plugin/.test(upsertLog) &&
      /Owner: owner-verify/.test(upsertLog) &&
      /"created":true/.test(upsertLog),
    "installed OpenCode plugin returned created row text and details",
  );
  check(
    "opencode.list.output",
    /Project status board \(1 row\)/.test(listLog) &&
      /#1 \[pending\] verify-opencode: initial state/.test(listLog),
    "installed OpenCode plugin list output shows the persisted row",
  );
  check(
    "opencode.update.output",
    /Updated row\./.test(updateLog) &&
      /#1 \[blocked\] verify-opencode: blocked state/.test(updateLog) &&
      /updated by installed OpenCode board plugin/.test(updateLog) &&
      /Owner: owner-verify/.test(updateLog),
    "installed OpenCode plugin update output shows edited row with owner preserved",
  );
  check(
    "opencode.delete.output",
    /Deleted row\./.test(deleteLog) &&
      /#1 \[blocked\] verify-opencode: blocked state/.test(deleteLog) &&
      /0 rows remaining/.test(deleteLog),
    "installed OpenCode plugin delete output shows removed row",
  );
  check(
    "opencode.upsert.board",
    afterUpsert &&
      afterUpsert.version === 1 &&
      afterUpsert.nextId === 2 &&
      afterUpsert.rows.length === 1 &&
      afterUpsert.rows[0].id === 1 &&
      afterUpsert.rows[0].subject === "verify-opencode: initial state" &&
      afterUpsert.rows[0].status === "pending" &&
      afterUpsert.rows[0].description === "created by installed OpenCode board plugin" &&
      afterUpsert.rows[0].owner === "owner-verify" &&
      isoString(afterUpsert.rows[0].updatedAt),
    "opencode-board-after-upsert.json matches expected canonical row",
  );
  check(
    "opencode.update.board",
    afterUpdate &&
      afterUpdate.nextId === 2 &&
      afterUpdate.rows.length === 1 &&
      afterUpdate.rows[0].id === 1 &&
      afterUpdate.rows[0].subject === "verify-opencode: blocked state" &&
      afterUpdate.rows[0].status === "blocked" &&
      afterUpdate.rows[0].description === "updated by installed OpenCode board plugin" &&
      afterUpdate.rows[0].owner === "owner-verify",
    "opencode-board-after-update.json preserves owner and nextId while updating fields",
  );
  check(
    "opencode.delete.board",
    afterDelete &&
      afterDelete.version === 1 &&
      afterDelete.nextId === 2 &&
      afterDelete.rows.length === 0,
    "opencode-board-after-delete.json has no rows and keeps nextId",
  );
  check(
    "opencode.file.mode.0600",
    existsSync(boardPath) && modeOf(boardPath) === 0o600,
    `board file mode ${existsSync(boardPath) ? modeOf(boardPath).toString(8) : "missing"}`,
  );
  check(
    "opencode.parent.mode.0700",
    existsSync(dirname(boardPath)) && modeOf(dirname(boardPath)) === 0o700,
    `board dir mode ${existsSync(dirname(boardPath)) ? modeOf(dirname(boardPath)).toString(8) : "missing"}`,
  );
  check(
    "opencode.board.atomic.clean",
    existsSync(dirname(boardPath)) &&
      JSON.stringify(readdirSync(dirname(boardPath))) === JSON.stringify(["board.json"]),
    "board directory contains only board.json after atomic writes",
  );
  check(
    "opencode.command.notify",
    /NOTIFY level=info/.test(notifyLog) &&
      notifyLog.includes("Project status board (2 rows)") &&
      notifyLog.includes("#1 [pending] example: current state") &&
      notifyLog.includes("#2 [pending] other: queued") &&
      notifyLog.includes(`Board: ${commandBoardPath}`) &&
      /COMMAND_RETURNED:/.test(notifyLog),
    "command notified rendered board when ctx.ui.notify exists",
  );
  check(
    "opencode.command.fallback",
    !/NOTIFY level=/.test(fallbackLog) &&
      fallbackLog.includes("Project status board (2 rows)") &&
      fallbackLog.includes("#1 [pending] example: current state") &&
      fallbackLog.includes("#2 [pending] other: queued") &&
      fallbackLog.includes(`Board: ${commandBoardPath}`) &&
      /COMMAND_RETURNED:/.test(fallbackLog),
    "command printed rendered board when ctx.ui.notify is absent",
  );
  check(
    "opencode.error.unknown",
    /TOOL_ERROR: Unknown project_status action: bogus/.test(
      readText(join(logDir, "opencode-error-unknown.log")),
    ),
    "unknown action rejected with explicit error",
  );
  check(
    "opencode.error.delete-missing",
    /TOOL_ERROR: Row #99 not found/.test(
      readText(join(logDir, "opencode-error-delete-missing.log")),
    ),
    "deleting a missing row rejected with explicit error",
  );
  check(
    "opencode.error.subject",
    /TOOL_ERROR: subject must be a non-empty string/.test(
      readText(join(logDir, "opencode-error-subject.log")),
    ),
    "blank subject rejected with explicit error",
  );
  check(
    "opencode.error.invalid-json",
    /TOOL_ERROR: Invalid board JSON/.test(
      readText(join(logDir, "opencode-error-invalid-json.log")),
    ) &&
      existsSync(join(oc, "invalid-board.json")) &&
      readText(join(oc, "invalid-board.json")) === "{bad",
    "invalid board JSON rejected and file left unmutated",
  );
  check(
    "opencode.error.invalid-row",
    /TOOL_ERROR: Invalid row 0/.test(
      readText(join(logDir, "opencode-error-invalid-row.log")),
    ) &&
      /id must be a positive integer/.test(
        readText(join(logDir, "opencode-error-invalid-row.log")),
      ) &&
      readText(join(oc, "invalid-row-board.json")) ===
        '{"version":1,"rows":[{"id":0,"subject":"bad","status":"pending"}]}',
    "invalid row rejected and file left unmutated",
  );
  check(
    "opencode.error.no-mutation",
    (() => {
      const current = readJson(boardPath);
      return current && current.nextId === 2 && current.rows.length === 0;
    })(),
    "validation errors left the main board unchanged",
  );
  check(
    "opencode.gating.missing",
    /RESULT_CONTENT:\n\nRESULT_DETAILS:\nnull/.test(gateMissingLog) &&
      !existsSync(join(oc, "gate-missing-board.json")),
    "missing chief.json silently no-ops and writes no board",
  );
  check(
    "opencode.gating.mismatch",
    /RESULT_CONTENT:\n\nRESULT_DETAILS:\nnull/.test(gateMismatchLog) &&
      !existsSync(join(oc, "gate-mismatch-board.json")) &&
      readText(join(oc, "moshi-mismatch", "chief.json")) === '{"sessionId":"other-session"}\n',
    "mismatched chief.json silently no-ops, writes no board, and stays read-only",
  );
  check(
    "opencode.gating.command",
    !/NOTIFY level=/.test(gateMismatchCommandLog) &&
      !gateMismatchCommandLog.includes("Project status board") &&
      gateMismatchCommandLog.trimEnd().endsWith("COMMAND_RETURNED:"),
    "mismatched chief.json command silently no-ops without notify",
  );
  check(
    "opencode.gating.real-fixture",
    realChiefFixture &&
      realChiefFixture.chief &&
      realChiefFixture.chief.sessionId === "01a29492-e8f0-71d3-b2b8-af8125800b26" &&
      Array.isArray(realChiefFixture.ended) &&
      realChiefFixture.ended.some(
        (entry) => entry.sessionId === "ses_d694fc52cffesvImA5F7sV5KnX",
      ) &&
      realChiefFixture.nextTask &&
      realChiefFixture.nextTask.session &&
      realChiefFixture.nextTask.session.sessionId ===
        "ses_nexttask_0000000000000000001",
    "real-shaped fixture has live chief.sessionId plus ended/nextTask session ids",
  );
  check(
    "opencode.gating.real-ended-list",
    /RESULT_CONTENT:\n\nRESULT_DETAILS:\nnull/.test(gateRealEndedListLog),
    "shadow session id from ended[] silently no-ops on list",
  );
  check(
    "opencode.gating.real-ended-upsert",
    /RESULT_CONTENT:\n\nRESULT_DETAILS:\nnull/.test(gateRealEndedUpsertLog),
    "shadow session id from ended[] silently no-ops on upsert",
  );
  check(
    "opencode.gating.real-ended-delete",
    /RESULT_CONTENT:\n\nRESULT_DETAILS:\nnull/.test(gateRealEndedDeleteLog),
    "shadow session id from ended[] silently no-ops on delete",
  );
  check(
    "opencode.gating.real-ended-command",
    !/NOTIFY level=/.test(gateRealEndedCommandLog) &&
      !gateRealEndedCommandLog.includes("Project status board") &&
      gateRealEndedCommandLog.trimEnd().endsWith("COMMAND_RETURNED:"),
    "shadow session id from ended[] command silently no-ops without notify",
  );
  check(
    "opencode.gating.real-nexttask",
    /RESULT_CONTENT:\n\nRESULT_DETAILS:\nnull/.test(gateRealNexttaskLog),
    "nextTask session id silently no-ops on list",
  );
  check(
    "opencode.gating.real-ended.no-write",
    realEndedBefore.length > 0 &&
      realEndedAfter === realEndedBefore &&
      readText(join(oc, "moshi-real", "chief.json")) === realChiefFixtureText,
    "real-shaped chief.json stayed read-only and denied calls left seeded board unchanged",
  );
  check(
    "opencode.gating.real-chief",
    /Project status board \(2 rows\)/.test(gateRealChiefLog) &&
      gateRealChiefLog.includes("#1 [pending] example: current state") &&
      gateRealChiefLog.includes("#2 [pending] other: queued"),
    "live chief.sessionId from real-shaped chief.json still authorizes tool",
  );
  if (runtimeStepExit === undefined) {
    check(
      "opencode.real-runtime.attempt",
      runtimeLog === "" && runtimeServerLog === "",
      "opencode binary not on PATH; real runtime attempt skipped",
    );
  } else {
    check(
      "opencode.real-runtime.attempt",
      runtimeLog.length > 0 &&
        /cli starting|serve|Standalone server|permission denied/.test(
          `${runtimeLog}\n${runtimeServerLog}`,
        ),
      `real OpenCode isolated runtime attempted (exit ${runtimeStepExit}); see opencode-real-runtime logs`,
    );
  }
  check(
    "opencode.uninstall.clean",
    /removed .*plugins\/omp-project-status\.js/.test(uninstallLog) &&
      /removed .*lib\/omp-project-status\/board\.js/.test(uninstallLog) &&
      /removed .*lib\/omp-project-status\/board-actions\.js/.test(uninstallLog) &&
      !existsSync(pluginPath) &&
      !existsSync(join(helperDir, "board.js")) &&
      !existsSync(join(helperDir, "board-actions.js")) &&
      !existsSync(helperDir) &&
      existsSync(join(configOpenCode, "plugins", "unrelated.js")) &&
      existsSync(join(configOpenCode, "lib", "unrelated.js")) &&
      readText(join(oc, "home", ".pi", "agent", "extensions", "sentinel.js")) === "pi sentinel\n" &&
      readText(join(oc, "home", ".omp", "profiles", "chief", "agent", "extensions", "sentinel.js")) ===
        "omp sentinel\n" &&
      readText(join(oc, "home", ".config", "pi", "sentinel.json")) === "{}\n",
    "uninstall removed only installed plugin/helper and left unrelated, omp, and Pi files untouched",
  );
  check(
    "opencode.uninstall.idempotent",
    /absent .*plugins\/omp-project-status\.js/.test(uninstallIdemLog) &&
      /absent .*lib\/omp-project-status\/board\.js/.test(uninstallIdemLog) &&
      /absent .*lib\/omp-project-status\/board-actions\.js/.test(uninstallIdemLog),
    "second uninstall run reported absent files",
  );
}

function checkOpencodeTui() {
  const oc = join(scratch, "opencode-tui");
  const opencodeDir = join(oc, "config", "opencode");
  const pluginDir = join(opencodeDir, "plugins", "opencode-project-status");
  const boardPath = join(oc, "tui-state", "board.json");
  const installLog = readText(join(logDir, "opencode-tui-install.log"));
  const installIdemLog = readText(join(logDir, "opencode-tui-install-idempotent.log"));
  const installedModes = readText(join(logDir, "opencode-tui-installed-modes.txt"));
  const installedStatus = readText(join(logDir, "opencode-tui-installed-status.js"));
  const driveLog = readText(join(logDir, "opencode-tui-drive.log"));
  const uninstallLog = readText(join(logDir, "opencode-tui-uninstall.log"));
  const uninstallIdemLog = readText(join(logDir, "opencode-tui-uninstall-idempotent.log"));
  const installedFiles = readText(join(logDir, "opencode-tui-installed-files.txt"));
  const names = ["board.js", "runtime.js", "status.js", "tui.js"];

  for (const name of [
    "opencode-tui-install",
    "opencode-tui-install-idempotent",
    "opencode-tui-drive",
    "opencode-tui-uninstall",
    "opencode-tui-uninstall-idempotent",
  ]) {
    check(`opencode-tui.step.${name}`, stepExit(name) === 0, `expected exit 0, got ${stepExit(name)}`);
  }

  check(
    "opencode-tui.install.layout",
    names.every(
      (name) =>
        new RegExp(`created .*plugins/opencode-project-status/${name.replace(".", "\\.")}`).test(
          installLog,
        ) &&
        new RegExp(`^600 ${name.replace(".", "\\.")}$`, "m").test(installedModes) &&
        installedFiles.includes(`./plugins/opencode-project-status/${name}`),
    ) &&
      /^700 \.$/m.test(installedModes) &&
      /from "\.\/board\.js";/.test(installedStatus) &&
      !/\.\.\/\.\.\/src\/board\.js/.test(installedStatus) &&
      installedFiles.includes("./plugins/omp-project-status.js") &&
      installedFiles.includes("./plugins/someone-else/tui.js") &&
      installedFiles.includes("./lib/omp-project-status/board.js"),
    "install created only the opencode-project-status TUI directory/files with 0600 files in 0700 dir and rewritten helper import; server/unrelated files remain",
  );
  check(
    "opencode-tui.install.idempotent",
    names.every((name) =>
      new RegExp(`unchanged .*plugins/opencode-project-status/${name.replace(".", "\\.")}`).test(
        installIdemLog,
      ),
    ),
    "second TUI install run reported unchanged files",
  );

  const driveJson = (key) => {
    const match = new RegExp(`^${key}=(.*)$`, "m").exec(driveLog);
    if (!match) return null;
    try {
      return JSON.parse(match[1]);
    } catch {
      return null;
    }
  };

  check(
    "opencode-tui.plugin.registration",
    /PLUGIN_ID opencode-project-status/.test(driveLog) &&
      /SLOTS append=app,append=session\.panel/.test(driveLog) &&
      /KEYMAP mode=global command=opencode-project-status\.toggle bind=<leader>d palette=true/.test(
        driveLog,
      ) &&
      /MISSING_THEME_OK=true/.test(driveLog) &&
      /DRIVE_OK/.test(driveLog),
    "installed TUI plugin registered session.panel/app slots and toggle keymap command through fake TUI host",
  );
  check(
    "opencode-tui.panel.auto-open.toggle.route",
    /^AUTO_OPEN_HOME=undefined$/m.test(driveLog) &&
      /^PANEL_OPEN name=opencode-project-status\.board session=verify-session-1$/m.test(driveLog) &&
      /^TOGGLE_CLOSE=closed$/m.test(driveLog) &&
      /^TOGGLE_OPEN=open$/m.test(driveLog) &&
      /^ROUTE_PANEL_SESSION=verify-session-2$/m.test(driveLog),
    "panel did not auto-open on home, auto-opened on session route, toggled close/open, and reopened on route change",
  );
  const panelText = driveJson("PANEL_TEXT_JSON");
  const divider42 = "─".repeat(40);
  const divider10 = "─".repeat(10);
  const expectedPanelText = [
    "Project status · 9",
    divider42,
    "",
    "✓ Portstamp: idle; main 34c42bc; PR #16",
    "  merged; verifier PASS; CI green",
    "",
    "! pstack-setup: awaits approval",
    "",
    "● Reminders: active",
    "",
    "! Dctlab: blockers parked",
    "",
    "✓ Injection Sentinel: PASS/merged/green",
    "",
    "✓ Chief runtime: merged+live",
    "",
    "● verify-tui: active row with a longer",
    "  subject that wraps cleanly across",
    "  lines",
    "",
    "✗ verify-tui: blocked row",
    "",
    "○ plain: subject",
  ];
  const cleanLines = (lines) =>
    Array.isArray(lines) &&
    lines.every(
      (line) =>
        typeof line === "string" &&
        line === line.trimEnd() &&
        !line.includes("\n") &&
        !line.includes("\t"),
    );
  const cleanSpacing = (lines) =>
    Array.isArray(lines) &&
    lines.length >= 4 &&
    typeof lines[0] === "string" &&
    lines[0].length > 0 &&
    /^─+$/.test(lines[1]) &&
    lines[2] === "" &&
    lines.at(-1) !== "" &&
    !lines.some((line, index) => line === "" && lines[index + 1] === "");
  const rowMarkersClean = (lines) =>
    Array.isArray(lines) &&
    lines
      .slice(3)
      .every(
        (line) =>
          line === "" || line.startsWith("  ") || /^[✓!✗●○] /.test(line),
      );
  check(
    "opencode-tui.panel.render",
    JSON.stringify(panelText) === JSON.stringify(expectedPanelText) &&
      cleanLines(panelText) &&
      cleanSpacing(panelText) &&
      rowMarkersClean(panelText) &&
      /^STYLE_THEME header=#82b4fb divider=#393f4a name=#e0e0e1 detail=#9398a2 success=#aad482 warning=#f5a742 active=#68d0dd error=#e8828b neutral=#9398a2$/m.test(
        driveLog,
      ),
    "panel rendered styled header/count/divider and glyph-marked wrapped rows in board order, collapsed newlines, excluded deleted/archived rows, and separated heading/projects with single blank lines",
  );
  const style = driveJson("PANEL_STYLE_JSON");
  check(
    "opencode-tui.panel.style",
    style &&
      style.headerFg === "#82b4fb" &&
      style.headerBold === true &&
      style.dividerFg === "#393f4a" &&
      style.dividerWidth === 40 &&
      style.firstRow?.glyphFg === "#aad482" &&
      style.firstRow?.nameBold === true &&
      style.firstRow?.nameFg === "#e0e0e1" &&
      style.firstRow?.detailFg === "#9398a2" &&
      style.continuationIndent === 2 &&
      style.glyphs?.success === "✓" &&
      style.glyphs?.warning === "!" &&
      style.glyphs?.active === "●" &&
      style.glyphs?.error === "✗" &&
      style.glyphs?.neutral === "○" &&
      /^STYLE_ROLES header=accent\+bold divider=border\+bold text glyph=tone\+bold name=base\+bold detail=muted continuation=2-space-indent$/m.test(
        driveLog,
      ),
    "styled JSX tree used host theme tokens for accent header, border divider, tone glyphs, bold names, and muted wrapped detail with hanging indent",
  );
  check(
    "opencode-tui.panel.theme.fallback",
    /^MISSING_THEME_OK=true$/m.test(driveLog) &&
      JSON.stringify(driveJson("MISSING_THEME_COLORS_JSON")) === "[]" &&
      JSON.stringify(driveJson("MISSING_THEME_TEXT_JSON")) === JSON.stringify(panelText),
    "missing theme rendered the same glyph/bold hierarchy without hardcoded colors",
  );
  check(
    "opencode-tui.panel.wrap.spacing",
    /^PANEL_RENDER_BEGIN width=42$/m.test(driveLog) &&
      /^PANEL_RENDER_END$/m.test(driveLog) &&
      /^✓ Portstamp: idle; main 34c42bc; PR #16$/m.test(driveLog) &&
      /^  merged; verifier PASS; CI green$/m.test(driveLog) &&
      /^● verify-tui: active row with a longer$/m.test(driveLog) &&
      /^  subject that wraps cleanly across$/m.test(driveLog) &&
      /^  lines$/m.test(driveLog) &&
      panelText[3] === "✓ Portstamp: idle; main 34c42bc; PR #16" &&
      panelText[4] === "  merged; verifier PASS; CI green" &&
      panelText[6] === "! pstack-setup: awaits approval",
    "fake-host drive printed wrapped multi-line project blocks with hanging indent, tone glyphs, and blank separator lines to the visual proof log",
  );
  const narrowText = driveJson("NARROW_TEXT_JSON");
  const expectedNarrowText = [
    "Project s…",
    divider10,
    "",
    "✓ Portstam",
    "  p: idle;",
    "  main",
    "  34c42bc;",
    "  PR #16",
    "  merged;",
    "  verifier",
    "  PASS; CI",
    "  green",
    "",
    "! pstack-s",
    "  etup:",
    "  awaits",
    "  approval",
    "",
    "● Reminder",
    "  s:",
    "  active",
    "",
    "! Dctlab:",
    "  blockers",
    "  parked",
    "",
    "✓ Injectio",
    "  n",
    "  Sentinel",
    "  :",
    "  PASS/mer",
    "  ged/gree",
    "  n",
    "",
    "✓ Chief",
    "  runtime:",
    "  merged+l",
    "  ive",
    "",
    "● verify-t",
    "  ui:",
    "  active",
    "  row with",
    "  a longer",
    "  subject",
    "  that",
    "  wraps",
    "  cleanly",
    "  across",
    "  lines",
    "",
    "✗ verify-t",
    "  ui:",
    "  blocked",
    "  row",
    "",
    "○ plain:",
    "  subject",
  ];
  const narrowBlocks =
    Array.isArray(narrowText) && narrowText.length > 3
      ? narrowText.slice(3).join("\n").split("\n\n")
      : [];
  const narrowSubjects = [
    "Portstamp: idle; main 34c42bc; PR #16 merged; verifier PASS; CI green",
    "pstack-setup: awaits approval",
    "Reminders: active",
    "Dctlab: blockers parked",
    "Injection Sentinel: PASS/merged/green",
    "Chief runtime: merged+live",
    "verify-tui: active row with a longer subject that wraps cleanly across lines",
    "verify-tui: blocked row",
    "plain: subject",
  ];
  const narrowMatch = /^NARROW_MAX=(\d+)$/m.exec(driveLog);
  check(
    "opencode-tui.panel.width",
    Array.isArray(narrowText) &&
      JSON.stringify(narrowText) === JSON.stringify(expectedNarrowText) &&
      narrowText.every((line) => Array.from(line).length <= 10) &&
      narrowText[1] === divider10 &&
      cleanLines(narrowText) &&
      cleanSpacing(narrowText) &&
      rowMarkersClean(narrowText) &&
      narrowText.slice(3).every((line) => !line.endsWith("…")) &&
      narrowBlocks.length === narrowSubjects.length &&
      narrowBlocks.every(
        (block, index) =>
          block.length > 0 &&
          block.split("\n").every((line) => line.length > 0) &&
          block
            .split("\n")
            .map((line) => line.slice(2))
            .join(" ")
            .replace(/\s+/g, "") === narrowSubjects[index].replace(/\s+/g, ""),
      ) &&
      /^NARROW_RENDER_BEGIN width=12$/m.test(driveLog) &&
      /^NARROW_RENDER_END$/m.test(driveLog) &&
      narrowMatch &&
      Number(narrowMatch[1]) <= 10 &&
      /^REWIDEN_MATCH=true$/m.test(driveLog) &&
      JSON.stringify(driveJson("OTHER_PANEL_TEXT_JSON")) === "[]",
    "narrow width re-wrapped every row within content width with hanging indent and no truncation/content loss, widened back reactively, and another plugin's panel rendered nothing",
  );
  check(
    "opencode-tui.panel.empty.malformed",
    JSON.stringify(driveJson("MISSING_TEXT_JSON")) ===
      JSON.stringify([
        "Project status · 0",
        divider42,
        "",
        "No active rows.",
      ]) &&
      JSON.stringify(driveJson("MALFORMED_TEXT_JSON")) ===
        JSON.stringify([
          "Project status · 0",
          divider42,
          "",
          "Project status unavailable",
          "Board file is malformed.",
        ]) &&
      cleanSpacing(driveJson("MISSING_TEXT_JSON")) &&
      cleanSpacing(driveJson("MALFORMED_TEXT_JSON")) &&
      cleanLines(driveJson("MALFORMED_TEXT_JSON")),
    "missing board showed safe empty view and malformed board showed safe unavailable view with header/count/divider spacing and no trailing spaces",
  );
  check(
    "opencode-tui.panel.refresh",
    JSON.stringify(driveJson("REFRESH_BEFORE_JSON")) ===
      JSON.stringify([
        "Project status · 1",
        divider42,
        "",
        "! refresh: before",
      ]) &&
      JSON.stringify(driveJson("REFRESH_AFTER_JSON")) ===
        JSON.stringify([
          "Project status · 2",
          divider42,
          "",
          "● refresh: after",
          "",
          "! refresh: added",
        ]) &&
      JSON.stringify(driveJson("SESSION_REFRESH_BEFORE_JSON")) ===
        JSON.stringify([
          "Project status · 1",
          divider42,
          "",
          "! session: before",
        ]) &&
      JSON.stringify(driveJson("SESSION_REFRESH_AFTER_JSON")) ===
        JSON.stringify([
          "Project status · 1",
          divider42,
          "",
          "! session: after",
        ]) &&
      cleanSpacing(driveJson("REFRESH_AFTER_JSON")),
    "mounted panel refreshed reactively on board file change and on session route change with styled header and project block spacing",
  );
  check(
    "opencode-tui.board.modes",
    existsSync(boardPath) &&
      modeOf(boardPath) === 0o600 &&
      modeOf(dirname(boardPath)) === 0o700 &&
      readText(join(oc, "tui-state", "malformed-board.json")) === "{bad",
    "canonical board writes kept 0600 file in 0700 parent; malformed fixture stayed unchanged",
  );
  check(
    "opencode-tui.uninstall.clean",
    names.every(
      (name) =>
        new RegExp(`removed .*plugins/opencode-project-status/${name.replace(".", "\\.")}`).test(
          uninstallLog,
        ) && !existsSync(join(pluginDir, name)),
    ) &&
      !existsSync(pluginDir) &&
      readText(join(opencodeDir, "plugins", "omp-project-status.js")) === "// server plugin sentinel\n" &&
      readText(join(opencodeDir, "lib", "omp-project-status", "board.js")) ===
        "// server helper sentinel\n" &&
      readText(join(opencodeDir, "plugins", "someone-else", "tui.js")) ===
        "// unrelated tui plugin\n" &&
      readText(join(oc, "home", ".pi", "agent", "extensions", "sentinel.js")) ===
        "pi sentinel\n" &&
      readText(join(oc, "home", ".omp", "profiles", "chief", "agent", "extensions", "sentinel.js")) ===
        "omp sentinel\n",
    "uninstall removed only its own TUI files/dir and left server plugin/helper, unrelated TUI plugin, and Pi/omp sentinels untouched",
  );
  check(
    "opencode-tui.uninstall.idempotent",
    names.every((name) =>
      new RegExp(`absent .*plugins/opencode-project-status/${name.replace(".", "\\.")}`).test(
        uninstallIdemLog,
      ),
    ),
    "second TUI uninstall run reported absent files",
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
else if (mode === "opencode") checkOpencode();
else if (mode === "opencode-tui") checkOpencodeTui();
else if (mode === "visual-proof") checkVisual();
else {
  process.stderr.write(`checks.mjs: unknown mode ${mode}\n`);
  process.exit(2);
}

process.stdout.write(`ASSERTIONS: ${passes} passed, ${failures} failed\n`);
process.exit(failures > 0 ? 1 : 0);
