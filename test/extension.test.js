import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import projectStatusExtension from "../src/extension.js";

function fakePi() {
  const tools = new Map();
  const commands = new Map();
  return {
    tools,
    commands,
    pi: {
      registerTool(definition) {
        tools.set(definition.name, definition);
      },
      registerCommand(name, definition) {
        commands.set(name, definition);
      },
    },
  };
}

function tempDir() {
  return mkdtempSync(join(tmpdir(), "omp-project-status-ext-"));
}

test("extension registers project_status tool and project-status command without shadowing todo", async () => {
  const tmp = tempDir();
  try {
    const { pi, tools, commands } = fakePi();
    projectStatusExtension(pi, { boardPath: join(tmp, "state", "board.json") });
    assert.deepEqual([...tools.keys()], ["project_status"]);
    assert.deepEqual([...commands.keys()], ["project-status"]);
    assert.notEqual([...tools.keys()][0], "todo");

    const tool = tools.get("project_status");
    const schema = tool.parameters;
    assert.deepEqual(schema.required, ["action"]);
    assert.deepEqual(schema.properties.action.enum, ["list", "upsert", "delete"]);
    assert.equal(schema.additionalProperties, false);
    assert.equal(typeof tool.execute, "function");
    assert.equal(typeof commands.get("project-status").handler, "function");

    await assert.rejects(() => tool.execute("call-1", { action: "bogus" }), /Unknown project_status action/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("project_status tool upserts, lists, updates, deletes, and persists JSON", async () => {
  const tmp = tempDir();
  try {
    const boardPath = join(tmp, "state", "board.json");
    const { pi, tools, commands } = fakePi();
    projectStatusExtension(pi, { boardPath });
    const tool = tools.get("project_status");

    const created = await tool.execute("call-1", {
      action: "upsert",
      subject: "alpha: active",
      description: "first detail",
      owner: "owner-a",
    });
    assert.equal(created.details.created, true);
    assert.equal(created.details.row.id, 1);
    assert.equal(created.details.boardPath, boardPath);
    assert.match(created.content[0].text, /^Created row\./);
    assert.match(created.content[0].text, /#1 \[pending\] alpha: active/);
    assert.equal(statSync(boardPath).mode & 0o777, 0o600);
    assert.equal(statSync(join(tmp, "state")).mode & 0o777, 0o700);

    const onDisk = JSON.parse(readFileSync(boardPath, "utf8"));
    assert.equal(onDisk.rows.length, 1);
    assert.equal(onDisk.rows[0].description, "first detail");
    assert.match(onDisk.rows[0].updatedAt, /^\d{4}-\d{2}-\d{2}T/);

    const listed = await tool.execute("call-2", { action: "list" });
    assert.equal(listed.details.count, 1);
    assert.match(listed.content[0].text, /Project status board \(1 row\)/);
    assert.match(listed.content[0].text, new RegExp(boardPath.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(listed.content[0].text, /#1 \[pending\] alpha: active/);

    const updated = await tool.execute("call-3", {
      action: "upsert",
      id: 1,
      subject: "alpha: blocked",
      status: "blocked",
      description: "waiting on reviewer",
    });
    assert.equal(updated.details.created, false);
    assert.match(updated.content[0].text, /^Updated row\./);
    assert.equal(JSON.parse(readFileSync(boardPath, "utf8")).rows[0].owner, "owner-a");

    const notified = [];
    const ctx = { ui: { notify: (text, level) => notified.push({ text, level }) } };
    await commands.get("project-status").handler("", ctx);
    assert.equal(notified.length, 1);
    assert.equal(notified[0].level, "info");
    assert.match(notified[0].text, /Project status board \(1 row\)/);
    assert.match(notified[0].text, /#1 \[blocked\] alpha: blocked/);

    const deleted = await tool.execute("call-4", { action: "delete", id: 1 });
    assert.equal(deleted.details.count, 0);
    assert.match(deleted.content[0].text, /^Deleted row\./);
    assert.match(deleted.content[0].text, /0 rows remaining/);
    assert.equal(JSON.parse(readFileSync(boardPath, "utf8")).rows.length, 0);

    await assert.rejects(() => tool.execute("call-5", { action: "delete", id: 1 }), /Row #1 not found/);
    await assert.rejects(() => tool.execute("call-6", { action: "upsert" }), /subject is required/);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});

test("extension resolves the default board path from HOME when no boardPath option is given", async () => {
  const tmp = tempDir();
  try {
    const { pi, tools } = fakePi();
    projectStatusExtension(pi, { env: { HOME: join(tmp, "home") } });
    const result = await tools.get("project_status").execute("call-1", {
      action: "upsert",
      subject: "beta: queued",
    });
    assert.equal(
      result.details.boardPath,
      join(tmp, "home", ".local", "state", "omp-project-status", "board.json"),
    );
    assert.equal(JSON.parse(readFileSync(result.details.boardPath, "utf8")).rows.length, 1);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
});
