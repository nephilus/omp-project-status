#!/usr/bin/env node
import { spawn } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import readline from "node:readline";

function parseArgs(argv) {
  const opts = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (!arg.startsWith("--")) throw new Error(`Unexpected argument: ${arg}`);
    const value = argv[i + 1];
    if (value === undefined) throw new Error(`Missing value for ${arg}`);
    opts[arg.slice(2)] = value;
    i += 1;
  }
  return opts;
}

const opts = parseArgs(process.argv.slice(2));
for (const required of ["out", "err", "extension", "mock", "command"]) {
  if (!opts[required]) {
    process.stderr.write(`rpc-drive: missing --${required}\n`);
    process.exit(2);
  }
}

writeFileSync(opts.out, "");
writeFileSync(opts.err, "");

const ompArgs = [
  "--mode",
  "rpc",
  "--profile",
  process.env.OMP_PROFILE || "omp-project-status-verify-command",
  "--no-session",
  "-e",
  opts.extension,
  "-e",
  opts.mock,
  "--model",
  "mock/mock-model",
];

const child = spawn(process.env.OMP_BIN || "omp", ompArgs, {
  cwd: process.env.VERIFY_RPC_CWD || process.cwd(),
  env: process.env,
  stdio: ["pipe", "pipe", "pipe"],
});

let sawPromptResult = false;
let finished = false;
let stderrText = "";

child.stderr.on("data", (chunk) => {
  stderrText += chunk.toString();
});

const lineReader = readline.createInterface({ input: child.stdout });
lineReader.on("line", (line) => {
  appendFileSync(opts.out, `${line}\n`);
  try {
    const event = JSON.parse(line);
    if (event && event.type === "prompt_result") {
      sawPromptResult = true;
      finish(0);
    }
  } catch {
    // Keep raw output; non-JSON lines are still evidence.
  }
});

child.on("error", (error) => {
  appendFileSync(opts.err, `spawn error: ${error.message}\n`);
  finish(1);
});

child.on("close", (code) => {
  if (!finished) {
    finish(sawPromptResult ? 0 : 1, code);
  }
});

const timer = setTimeout(() => {
  appendFileSync(opts.err, "timeout waiting for RPC prompt_result\n");
  finish(1, "timeout");
}, 25000);

function finish(exitCode, note) {
  if (finished) return;
  finished = true;
  clearTimeout(timer);
  if (note !== undefined) {
    appendFileSync(opts.err, `rpc-drive finish note: ${note}\n`);
  }
  writeFileSync(opts.err, stderrText);
  try {
    child.stdin.end();
  } catch {}
  try {
    child.kill("SIGTERM");
  } catch {}
  const killTimer = setTimeout(() => {
    try {
      child.kill("SIGKILL");
    } catch {}
  }, 1500);
  killTimer.unref();
  process.exit(exitCode);
}

setTimeout(() => {
  if (finished) return;
  try {
    child.stdin.write(`${JSON.stringify({ type: "prompt", message: opts.command })}\n`);
  } catch (error) {
    appendFileSync(opts.err, `stdin write failed: ${error.message}\n`);
    finish(1);
  }
}, 250);
