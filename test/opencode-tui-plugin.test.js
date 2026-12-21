import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import {
  COMMAND_ID,
  KEYBIND,
  PANEL_NAME,
  PLUGIN_ID,
  createTuiPlugin,
  toggleProjectStatusPanel,
} from "../opencode/tui/plugin.js";
import { fallbackRuntime } from "../opencode/tui/runtime.js";
import { contentWidth } from "../opencode/tui/status.js";
import { writeBoard } from "../src/board.js";

function tempEnv() {
  const tmp = mkdtempSync(join(tmpdir(), "omp-project-status-tui-plugin-"));
  const env = {
    HOME: join(tmp, "home"),
    XDG_CONFIG_HOME: join(tmp, "config"),
    XDG_STATE_HOME: join(tmp, "state"),
    OMP_PROJECT_STATUS_BOARD: join(tmp, "board", "board.json"),
  };
  mkdirSync(env.HOME, { recursive: true });
  return { tmp, env };
}

function fakeTuiHost(initialRoute = { type: "home" }) {
  const solid = fallbackRuntime.solid;
  const [route, setRoute] = solid.createSignal(initialRoute);
  const [panel, setPanel] = solid.createSignal(undefined);
  const [width, setWidth] = solid.createSignal(42);
  const slots = [];
  const layers = [];
  const toasts = [];
  const ctx = {
    options: {},
    ui: {
      slot(claim) {
        slots.push(claim);
        return () => {};
      },
      router: {
        current: route,
      },
      panel: {
        open(name) {
          const currentRoute = route();
          if (!currentRoute || currentRoute.type !== "session") return false;
          setPanel((previous) =>
            previous &&
            previous.name === name &&
            previous.sessionID === currentRoute.sessionID
              ? previous
              : { name, sessionID: currentRoute.sessionID },
          );
          return true;
        },
        close() {
          setPanel(undefined);
        },
        current() {
          const currentPanel = panel();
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
        layers.push(factory);
      },
    },
  };
  return {
    ctx,
    slots,
    layers,
    toasts,
    route,
    setRoute,
    panel,
    setPanel,
    width,
    setWidth,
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

function panelSlot(host) {
  return host.slots.find((claim) => claim.append === "session.panel");
}

function appSlot(host) {
  return host.slots.find((claim) => claim.append === "app");
}

function renderPanel(host, panelInput) {
  return panelSlot(host).render(panelInput);
}

function waitFor(predicate, timeoutMs = 2500) {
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

function seedBoard(path, rows, nextId = rows.length + 1) {
  writeBoard(path, {
    version: 1,
    updatedAt: "2026-12-21T00:00:00.000Z",
    nextId,
    rows,
  });
}

test("TUI plugin registers real session.panel/app slots and keymap toggle, auto-opens on session routes", async () => {
  const { tmp, env } = tempEnv();
  try {
    const plugin = createTuiPlugin({ env, watch: false });
    assert.equal(plugin.id, PLUGIN_ID);
    assert.equal(PLUGIN_ID, "opencode-project-status");
    assert.equal(typeof plugin.setup, "function");

    const host = fakeTuiHost();
    await plugin.setup(host.ctx);

    assert.deepEqual(
      host.slots.map((claim) => claim.append).sort(),
      ["app", "session.panel"],
    );
    assert.equal(host.layers.length, 1);
    const layer = host.layers[0]();
    assert.equal(layer.mode, "global");
    assert.equal(layer.commands.length, 1);
    const command = layer.commands[0];
    assert.equal(command.id, COMMAND_ID);
    assert.equal(command.bind, KEYBIND);
    assert.equal(command.palette, true);
    assert.equal(typeof command.run, "function");

    appSlot(host).render({});
    assert.equal(host.panel(), undefined);

    // Toggle on a non-session route is safe and explains itself.
    command.run();
    assert.equal(host.panel(), undefined);
    assert.match(host.toasts[0].message, /Open a session/);

    // Entering a session route auto-opens the session panel contribution.
    host.setRoute({ type: "session", sessionID: "ses-one" });
    assert.equal(host.panel().name, PANEL_NAME);
    assert.equal(host.panel().sessionID, "ses-one");

    // Toggle closes the current panel; it stays closed until the route changes or toggled again.
    command.run();
    assert.equal(host.panel(), undefined);
    command.run();
    assert.equal(host.panel().name, PANEL_NAME);
    assert.equal(host.panel().sessionID, "ses-one");

    // Moving to another session auto-opens the panel for that session.
    host.setRoute({ type: "session", sessionID: "ses-two" });
    assert.equal(host.panel().name, PANEL_NAME);
    assert.equal(host.panel().sessionID, "ses-two");

    // The exported helper matches the command behavior.
    toggleProjectStatusPanel(host.ctx);
    assert.equal(host.panel(), undefined);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("TUI panel renders visible rows in board order with wrapping, blank blocks, and safe empty/malformed boards", async () => {
  const { tmp, env } = tempEnv();
  try {
    seedBoard(env.OMP_PROJECT_STATUS_BOARD, [
      { id: 1, subject: "alpha: pending", status: "pending" },
      { id: 2, subject: "beta: deleted", status: "deleted" },
      { id: 3, subject: "gamma: active\ncontinued", status: "active" },
      { id: 4, subject: "delta: archived", status: "archived" },
      { id: 5, subject: "epsilon: blocked", status: "blocked" },
    ]);
    const plugin = createTuiPlugin({ env, watch: false });
    const host = fakeTuiHost({ type: "session", sessionID: "ses-one" });
    await plugin.setup(host.ctx);

    const panelInput = {
      name: PANEL_NAME,
      sessionID: "ses-one",
      get width() {
        return host.width();
      },
    };
    const root = renderPanel(host, panelInput);
    const wide = collectText(root);
    assert.deepEqual(wide, [
      "Project status",
      "",
      "alpha: pending",
      "",
      "gamma: active continued",
      "",
      "epsilon: blocked",
    ]);
    assert.ok(wide.every((line) => !line.includes("\n") && !line.includes("\t")));
    assert.ok(wide.every((line) => line === line.trimEnd()));
    assert.equal(wide[0], "Project status");
    assert.equal(wide[1], "");
    assert.notEqual(wide.at(-1), "");
    assert.ok(!wide.some((line, index) => line === "" && wide[index + 1] === ""));

    // Width changes are read reactively and re-wrap rows without truncating them.
    host.setWidth(12);
    const narrow = collectText(root);
    assert.deepEqual(narrow, [
      "Project s…",
      "",
      "alpha:",
      "pending",
      "",
      "gamma:",
      "active",
      "continued",
      "",
      "epsilon:",
      "blocked",
    ]);
    assert.ok(narrow.every((line) => Array.from(line).length <= contentWidth(12)));
    assert.ok(narrow.every((line) => line === line.trimEnd()));
    const narrowBody = narrow.slice(2).filter((line) => line !== "");
    assert.ok(narrowBody.every((line) => !line.endsWith("…")));
    assert.equal(narrowBody.join(" "), "alpha: pending gamma: active continued epsilon: blocked");

    // Returning to a wide pane restores single-line rows in the same blocks.
    host.setWidth(42);
    assert.deepEqual(collectText(root), wide);

    // A non-matching panel name renders nothing (other plugins' panels coexist).
    const otherPanel = {
      name: "someone-else.panel",
      sessionID: "ses-one",
      width: 42,
    };
    assert.deepEqual(collectText(renderPanel(host, otherPanel)), []);

    // Missing board.
    rmSync(env.OMP_PROJECT_STATUS_BOARD, { force: true });
    const missingRoot = renderPanel(host, {
      name: PANEL_NAME,
      sessionID: "ses-one",
      width: 42,
    });
    assert.deepEqual(collectText(missingRoot), ["Project status", "", "No active rows."]);

    // Malformed board is safe and reports unavailable without throwing.
    writeFileSync(env.OMP_PROJECT_STATUS_BOARD, "{bad");
    const malformedRoot = renderPanel(host, {
      name: PANEL_NAME,
      sessionID: "ses-one",
      width: 42,
    });
    assert.deepEqual(collectText(malformedRoot), [
      "Project status",
      "",
      "Project status unavailable",
      "Board file is malformed.",
    ]);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("TUI panel wraps long subjects and unbreakable tokens into readable blocks across widths", async () => {
  const { tmp, env } = tempEnv();
  try {
    const subjects = [
      "Portstamp: idle; main 34c42bc; PR #16 merged; verifier PASS;",
      "Beta: pending follow-up",
      "token: 0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ tail",
    ];
    seedBoard(env.OMP_PROJECT_STATUS_BOARD, [
      { id: 1, subject: subjects[0], status: "active" },
      { id: 2, subject: subjects[1], status: "pending" },
      { id: 3, subject: subjects[2], status: "blocked" },
    ]);
    const plugin = createTuiPlugin({ env, watch: false });
    const host = fakeTuiHost({ type: "session", sessionID: "ses-wrap" });
    await plugin.setup(host.ctx);
    const panelInput = {
      name: PANEL_NAME,
      sessionID: "ses-wrap",
      get width() {
        return host.width();
      },
    };
    const root = renderPanel(host, panelInput);
    const wide = collectText(root);
    assert.deepEqual(wide, [
      "Project status",
      "",
      "Portstamp: idle; main 34c42bc; PR #16",
      "merged; verifier PASS;",
      "",
      "Beta: pending follow-up",
      "",
      "token:",
      "0123456789abcdefghijklmnopqrstuvwxyzABCD",
      "EFGHIJKLMNOPQRSTUVWXYZ tail",
    ]);
    assert.ok(wide.every((line) => Array.from(line).length <= contentWidth(42)));
    assert.ok(wide.every((line) => line === line.trimEnd()));
    assert.equal(wide[0], "Project status");
    assert.equal(wide[1], "");
    assert.equal(wide.at(-1), "EFGHIJKLMNOPQRSTUVWXYZ tail");

    for (const width of [12, 3, 80]) {
      host.setWidth(width);
      const lines = collectText(root);
      const maxWidth = contentWidth(width);
      assert.ok(lines.every((line) => Array.from(line).length <= maxWidth));
      assert.ok(lines.every((line) => line === line.trimEnd()));
      assert.ok(lines.every((line) => !line.includes("\n") && !line.includes("\t")));
      assert.equal(lines[0].length > 0, true);
      assert.equal(lines[1], "");
      assert.notEqual(lines.at(-1), "");
      assert.ok(!lines.some((line, index) => line === "" && lines[index + 1] === ""));
      assert.ok(!lines.slice(2).some((line) => line.endsWith("…")));
      const blocks = lines.slice(2).join("\n").split("\n\n");
      assert.equal(blocks.length, 3, `expected three project blocks at width ${width}`);
      assert.deepEqual(
        blocks.map((block) => block.replace(/\s+/g, "")),
        subjects.map((subject) => subject.replace(/\s+/g, "")),
      );
    }

    host.setWidth(12);
    const narrow = collectText(root);
    const narrowBlocks = narrow.slice(2).join("\n").split("\n\n");
    assert.ok(narrowBlocks[0].includes("\n"), "long subject did not wrap at narrow width");
    assert.equal(narrowBlocks[0].replace(/\s+/g, ""), subjects[0].replace(/\s+/g, ""));

    host.setWidth(80);
    const extraWide = collectText(root);
    assert.deepEqual(extraWide, [
      "Project status",
      "",
      subjects[0],
      "",
      subjects[1],
      "",
      subjects[2],
    ]);

    host.setWidth(42);
    assert.deepEqual(collectText(root), wide);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("TUI panel refreshes on board file changes and on session route/session changes", async () => {
  const { tmp, env } = tempEnv();
  try {
    seedBoard(env.OMP_PROJECT_STATUS_BOARD, [
      { id: 1, subject: "reactive: first state", status: "pending" },
    ]);

    // File-watch refresh keeps the mounted panel reactive.
    const watchedPlugin = createTuiPlugin({ env, pollIntervalMs: 25 });
    const watchedHost = fakeTuiHost({ type: "session", sessionID: "ses-one" });
    await watchedPlugin.setup(watchedHost.ctx);
    const watchedRoot = renderPanel(watchedHost, {
      name: PANEL_NAME,
      sessionID: "ses-one",
      width: 42,
    });
    assert.deepEqual(collectText(watchedRoot), [
      "Project status",
      "",
      "reactive: first state",
    ]);

    seedBoard(env.OMP_PROJECT_STATUS_BOARD, [
      { id: 1, subject: "reactive: second state", status: "active" },
      { id: 2, subject: "reactive: added row", status: "pending" },
      { id: 3, subject: "reactive: deleted row", status: "deleted" },
    ]);
    await waitFor(() => collectText(watchedRoot).includes("reactive: second state"));
    assert.deepEqual(collectText(watchedRoot), [
      "Project status",
      "",
      "reactive: second state",
      "",
      "reactive: added row",
    ]);

    // With the file watcher disabled, changing the panel's sessionID still re-reads the board.
    seedBoard(env.OMP_PROJECT_STATUS_BOARD, [
      { id: 1, subject: "session: before", status: "pending" },
    ]);
    const sessionPlugin = createTuiPlugin({ env, watch: false });
    const sessionHost = fakeTuiHost({ type: "session", sessionID: "ses-one" });
    await sessionPlugin.setup(sessionHost.ctx);
    const [sessionID, setSessionID] = fallbackRuntime.solid.createSignal("ses-one");
    const sessionRoot = renderPanel(sessionHost, {
      name: PANEL_NAME,
      get sessionID() {
        return sessionID();
      },
      width: 42,
    });
    assert.deepEqual(collectText(sessionRoot), [
      "Project status",
      "",
      "session: before",
    ]);

    seedBoard(env.OMP_PROJECT_STATUS_BOARD, [
      { id: 1, subject: "session: after", status: "pending" },
    ]);
    setSessionID("ses-two");
    assert.deepEqual(collectText(sessionRoot), [
      "Project status",
      "",
      "session: after",
    ]);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
