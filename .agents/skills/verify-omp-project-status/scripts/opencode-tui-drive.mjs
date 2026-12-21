#!/usr/bin/env node
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

function fail(message) {
  process.stderr.write(`opencode-tui-drive.mjs: ${message}\n`);
  process.exit(2);
}

const pluginPath = process.env.OPENCODE_TUI_PLUGIN_PATH;
if (!pluginPath) fail("OPENCODE_TUI_PLUGIN_PATH is required");
if (!process.env.OMP_PROJECT_STATUS_BOARD) fail("OMP_PROJECT_STATUS_BOARD is required");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function logLine(line) {
  process.stdout.write(`${line}\n`);
}

function logJson(prefix, value) {
  logLine(`${prefix}=${JSON.stringify(value)}`);
}

const pluginDir = dirname(pluginPath);
const mod = await import(`${pathToFileURL(pluginPath).href}?drive=${Date.now()}`);
const plugin = mod.default;
const {
  COMMAND_ID,
  KEYBIND,
  PANEL_NAME,
  PLUGIN_ID,
  createTuiPlugin,
} = mod;
const runtimeMod = await import(pathToFileURL(join(pluginDir, "runtime.js")).href);
const boardMod = await import(pathToFileURL(join(pluginDir, "board.js")).href);
const { fallbackRuntime } = runtimeMod;
const { writeBoard } = boardMod;

function seedBoard(path, rows, nextId = rows.length + 1) {
  writeBoard(path, {
    version: 1,
    updatedAt: "2026-12-21T00:00:00.000Z",
    nextId,
    rows,
  });
}

function createHost(initialRoute = { type: "home" }, initialWidth = 42) {
  const solid = fallbackRuntime.solid;
  const [route, setRoute] = solid.createSignal(initialRoute);
  const [panelState, setPanelState] = solid.createSignal(undefined);
  const [width, setWidth] = solid.createSignal(initialWidth);
  const slots = [];
  const layers = [];
  const toasts = [];
  const openCalls = [];

  const ctx = {
    options: {},
    theme: {},
    ui: {
      slot(claim) {
        const placementKeys = ["prepend", "append", "before", "after", "replace"].filter(
          (key) => claim[key] !== undefined,
        );
        assert(placementKeys.length === 1, "slot claim requires exactly one placement key");
        assert(typeof claim.render === "function", "slot claim requires render");
        slots.push(claim);
        return () => {
          const index = slots.indexOf(claim);
          if (index >= 0) slots.splice(index, 1);
        };
      },
      router: {
        current: route,
        navigate(next) {
          setRoute(next);
        },
      },
      panel: {
        open(name) {
          openCalls.push(name);
          const currentRoute = route();
          if (!currentRoute || currentRoute.type !== "session") return false;
          setPanelState((previous) =>
            previous &&
            previous.name === name &&
            previous.sessionID === currentRoute.sessionID
              ? previous
              : { name, sessionID: currentRoute.sessionID },
          );
          return true;
        },
        close() {
          setPanelState(undefined);
        },
        current() {
          const currentPanel = panelState();
          return currentPanel
            ? { name: currentPanel.name, sessionID: currentPanel.sessionID }
            : undefined;
        },
      },
      toast: {
        show(options) {
          toasts.push(options);
        },
      },
    },
    keymap: {
      layer(factory) {
        layers.push(factory());
      },
    },
  };

  return {
    ctx,
    slots,
    layers,
    toasts,
    openCalls,
    route,
    setRoute,
    panel: panelState,
    width,
    setWidth,
  };
}

function slotFor(host, placement) {
  const claim = host.slots.find((item) => item.append === placement);
  assert(claim, `missing ${placement} slot claim`);
  return claim;
}

function mountApp(host) {
  return slotFor(host, "app").render({});
}

function panelInput(host, overrides = {}) {
  return {
    get name() {
      return overrides.name ?? host.panel()?.name ?? PANEL_NAME;
    },
    get sessionID() {
      return overrides.sessionID ?? host.panel()?.sessionID ?? "";
    },
    get width() {
      return overrides.width ?? host.width();
    },
    get presentation() {
      return "panel";
    },
    get focused() {
      return false;
    },
    focus() {},
    close() {
      host.ctx.ui.panel.close();
    },
    toggleFullscreen() {},
  };
}

function collectText(node, out = []) {
  if (node === null || node === undefined || typeof node === "boolean") return out;
  if (typeof node === "string" || typeof node === "number") {
    out.push(String(node));
    return out;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectText(item, out);
    return out;
  }
  if (typeof node === "object" && typeof node.type === "string") {
    if (node.type === "text") {
      collectText(node.props.children, out);
      return out;
    }
    collectText(node.props.children, out);
  }
  return out;
}

function renderPanel(host, input) {
  return slotFor(host, "session.panel").render(input);
}

function waitFor(predicate, timeoutMs = 3000) {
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
      setTimeout(tick, 15);
    };
    tick();
  });
}

try {
  const boardPath = process.env.OMP_PROJECT_STATUS_BOARD;
  const workDir = dirname(boardPath);

  seedBoard(boardPath, [
    { id: 1, subject: "verify-tui: pending row", status: "pending" },
    { id: 2, subject: "verify-tui: deleted row", status: "deleted" },
    {
      id: 3,
      subject: "verify-tui: active row with a longer subject that wraps cleanly\nacross lines",
      status: "active",
    },
    { id: 4, subject: "verify-tui: archived row", status: "archived" },
    { id: 5, subject: "verify-tui: blocked row", status: "blocked" },
  ]);

  assert(plugin.id === PLUGIN_ID, `unexpected plugin id ${plugin.id}`);
  logLine(`PLUGIN_ID ${plugin.id}`);

  // Main installed default plugin through the real V2 TUI context surface.
  const host = createHost({ type: "home" }, 42);
  await plugin.setup(host.ctx);
  logLine(
    `SLOTS ${host.slots
      .map((claim) => `append=${claim.append}`)
      .sort()
      .join(",")}`,
  );
  assert(host.layers.length === 1, "expected one keymap layer");
  const command = host.layers[0].commands.find((item) => item.id === COMMAND_ID);
  assert(command, "toggle command missing");
  logLine(
    `KEYMAP mode=${host.layers[0].mode} command=${command.id} bind=${command.bind} palette=${command.palette}`,
  );
  assert(command.bind === KEYBIND && command.palette === true, "keymap binding mismatch");

  mountApp(host);
  assert(host.panel() === undefined, "panel must not open on home route");
  logLine(`AUTO_OPEN_HOME=${JSON.stringify(host.panel())}`);

  host.setRoute({ type: "session", sessionID: "verify-session-1" });
  assert(host.panel()?.name === PANEL_NAME, "panel did not auto-open on session route");
  assert(host.panel()?.sessionID === "verify-session-1", "panel sessionID mismatch");
  logLine(`PANEL_OPEN name=${host.panel().name} session=${host.panel().sessionID}`);

  command.run();
  assert(host.panel() === undefined, "toggle did not close panel");
  logLine("TOGGLE_CLOSE=closed");
  command.run();
  assert(host.panel()?.sessionID === "verify-session-1", "toggle did not reopen panel");
  logLine("TOGGLE_OPEN=open");

  host.setRoute({ type: "session", sessionID: "verify-session-2" });
  assert(host.panel()?.sessionID === "verify-session-2", "route change did not reopen panel");
  logLine(`ROUTE_PANEL_SESSION=${host.panel().sessionID}`);

  const root = renderPanel(host, panelInput(host));
  const wideLines = collectText(root);
  logJson("PANEL_TEXT_JSON", wideLines);
  logLine("PANEL_RENDER_BEGIN width=42");
  for (const line of wideLines) logLine(line);
  logLine("PANEL_RENDER_END");
  const expectedWide = [
    "Project status",
    "",
    "verify-tui: pending row",
    "",
    "verify-tui: active row with a longer",
    "subject that wraps cleanly across lines",
    "",
    "verify-tui: blocked row",
  ];
  assert(
    JSON.stringify(wideLines) === JSON.stringify(expectedWide),
    "panel lines did not filter/wrap/space rows as expected",
  );
  assert(
    wideLines.every((line) => !line.includes("\n") && !line.includes("\t")),
    "rendered row contains raw whitespace control characters",
  );
  assert(
    wideLines.every((line) => line === line.trimEnd()),
    "rendered panel line has trailing spaces",
  );
  assert(
    wideLines[0] === "Project status" &&
      wideLines[1] === "" &&
      wideLines.at(-1) !== "" &&
      !wideLines.some((line, index) => line === "" && wideLines[index + 1] === ""),
    "panel heading/list spacing is not exactly one blank separator",
  );

  // Narrow width re-wraps every block instead of truncating it.
  host.setWidth(12);
  const narrowLines = collectText(root);
  const narrowMax = Math.max(...narrowLines.map((line) => Array.from(line).length));
  logJson("NARROW_TEXT_JSON", narrowLines);
  logLine(`NARROW_MAX=${narrowMax}`);
  logLine("NARROW_RENDER_BEGIN width=12");
  for (const line of narrowLines) logLine(line);
  logLine("NARROW_RENDER_END");
  assert(narrowMax <= 10, `narrow render exceeded 10-column content width (${narrowMax})`);
  assert(
    narrowLines.every((line) => line === line.trimEnd()),
    "narrow render left trailing spaces",
  );
  assert(
    narrowLines[0] === "Project s…" &&
      narrowLines[1] === "" &&
      narrowLines.at(-1) !== "" &&
      !narrowLines.some((line, index) => line === "" && narrowLines[index + 1] === ""),
    "narrow panel heading/list spacing is not exactly one blank separator",
  );
  const expectedSubjects = [
    "verify-tui: pending row",
    "verify-tui: active row with a longer subject that wraps cleanly across lines",
    "verify-tui: blocked row",
  ];
  const narrowBody = narrowLines.slice(2);
  assert(
    narrowBody.filter((line) => line !== "").every((line) => !line.endsWith("…")),
    "narrow rows were truncated instead of wrapped",
  );
  const narrowBlocks = narrowBody.join("\n").split("\n\n");
  assert(narrowBlocks.length === 3, `expected 3 narrow project blocks, got ${narrowBlocks.length}`);
  assert(
    narrowBlocks.every((block, index) => {
      const lines = block.split("\n");
      return (
        lines.length > 0 &&
        lines.every((line) => line.length > 0) &&
        block.replace(/\s+/g, "") === expectedSubjects[index].replace(/\s+/g, "")
      );
    }),
    "narrow wrap lost or reordered project content",
  );

  // Width changes reactively re-expand the panel to its original wrapping.
  host.setWidth(42);
  const rewidened = collectText(root);
  logLine(`REWIDEN_MATCH=${JSON.stringify(rewidened) === JSON.stringify(wideLines)}`);
  assert(
    JSON.stringify(rewidened) === JSON.stringify(wideLines),
    "panel did not re-wrap after widening",
  );

  const otherPanelText = collectText(
    slotFor(host, "session.panel").render({
      name: "someone-else.panel",
      sessionID: "verify-session-2",
      width: 42,
    }),
  );
  logJson("OTHER_PANEL_TEXT_JSON", otherPanelText);
  assert(otherPanelText.length === 0, "plugin rendered inside another plugin's panel");

  // Missing board.
  const missingPath = join(workDir, "missing-board.json");
  const missingPlugin = createTuiPlugin({
    env: { ...process.env, OMP_PROJECT_STATUS_BOARD: missingPath },
    watch: false,
  });
  const missingHost = createHost({ type: "session", sessionID: "verify-session-missing" });
  await missingPlugin.setup(missingHost.ctx);
  const missingText = collectText(renderPanel(missingHost, panelInput(missingHost)));
  logJson("MISSING_TEXT_JSON", missingText);
  assert(
    JSON.stringify(missingText) === JSON.stringify(["Project status", "", "No active rows."]),
    "missing board did not render safe empty view",
  );

  // Malformed board.
  const malformedPath = join(workDir, "malformed-board.json");
  writeFileSync(malformedPath, "{bad");
  const malformedPlugin = createTuiPlugin({
    env: { ...process.env, OMP_PROJECT_STATUS_BOARD: malformedPath },
    watch: false,
  });
  const malformedHost = createHost({ type: "session", sessionID: "verify-session-malformed" });
  await malformedPlugin.setup(malformedHost.ctx);
  const malformedText = collectText(renderPanel(malformedHost, panelInput(malformedHost)));
  logJson("MALFORMED_TEXT_JSON", malformedText);
  assert(
    JSON.stringify(malformedText) ===
      JSON.stringify([
        "Project status",
        "",
        "Project status unavailable",
        "Board file is malformed.",
      ]),
    "malformed board did not render safe unavailable view",
  );

  // Reactive file refresh.
  const refreshPath = join(workDir, "refresh-board.json");
  seedBoard(refreshPath, [{ id: 1, subject: "refresh: before", status: "pending" }]);
  const refreshPlugin = createTuiPlugin({
    env: { ...process.env, OMP_PROJECT_STATUS_BOARD: refreshPath },
    pollIntervalMs: 25,
  });
  const refreshHost = createHost({ type: "session", sessionID: "verify-session-refresh" });
  await refreshPlugin.setup(refreshHost.ctx);
  const refreshRoot = renderPanel(refreshHost, panelInput(refreshHost));
  const refreshBefore = collectText(refreshRoot);
  logJson("REFRESH_BEFORE_JSON", refreshBefore);
  seedBoard(refreshPath, [
    { id: 1, subject: "refresh: after", status: "active" },
    { id: 2, subject: "refresh: added", status: "pending" },
  ]);
  await waitFor(() => collectText(refreshRoot).includes("refresh: after"));
  const refreshAfter = collectText(refreshRoot);
  logJson("REFRESH_AFTER_JSON", refreshAfter);
  assert(
    JSON.stringify(refreshAfter) ===
      JSON.stringify(["Project status", "", "refresh: after", "", "refresh: added"]),
    "panel did not refresh on board file change",
  );

  // Route/session-change refresh with the file watcher disabled.
  const sessionPath = join(workDir, "session-board.json");
  seedBoard(sessionPath, [{ id: 1, subject: "session: before", status: "pending" }]);
  const sessionPlugin = createTuiPlugin({
    env: { ...process.env, OMP_PROJECT_STATUS_BOARD: sessionPath },
    watch: false,
  });
  const sessionHost = createHost({ type: "session", sessionID: "verify-session-one" });
  await sessionPlugin.setup(sessionHost.ctx);
  const [sessionID, setSessionID] = fallbackRuntime.solid.createSignal("verify-session-one");
  const sessionInput = {
    name: PANEL_NAME,
    get sessionID() {
      return sessionID();
    },
    width: 42,
  };
  const sessionRoot = renderPanel(sessionHost, sessionInput);
  const sessionBefore = collectText(sessionRoot);
  logJson("SESSION_REFRESH_BEFORE_JSON", sessionBefore);
  seedBoard(sessionPath, [{ id: 1, subject: "session: after", status: "pending" }]);
  setSessionID("verify-session-two");
  const sessionAfter = collectText(sessionRoot);
  logJson("SESSION_REFRESH_AFTER_JSON", sessionAfter);
  assert(
    JSON.stringify(sessionAfter) ===
      JSON.stringify(["Project status", "", "session: after"]),
    "panel did not refresh on session route change",
  );

  logLine("DRIVE_OK");
} catch (error) {
  process.stderr.write(`opencode-tui-drive.mjs failed: ${error?.stack ?? error}\n`);
  process.exit(1);
}
