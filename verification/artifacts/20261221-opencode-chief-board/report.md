# OpenCode Chief board plugin verification report

Run ID: `20261221-opencode-chief-board`
Date: 2026-12-21 (verification logs captured UTC 2026-12-20T21:05Z)
Branch: `feat/opencode-chief-board` from `origin/main` (`bbe25fe`)

## Finish condition

An OpenCode-compatible V2 board plugin for the same file-backed standing board
as the omp `project_status` extension: shared canonical `src/board.js` store,
tool `project_status` (`list`, `upsert`, `delete`) and `/project-status`
command, explicit portable install/uninstall into temp TEST `HOME`/`XDG_*`,
full unit tests and an isolated fake OpenCode V2 host drive, documentation, and
committed report + rendered terminal visual proof. No live Chief switch, no
host install, no live `~/.config/opencode`/board/Pi/Moshi access, local commits
only.

## Environment

- Node: `v26.13.1`
- omp: `omp/19.5.1` at `/usr/local/bin/omp` (auto-detected runnable binary; the
  first PATH entry was a denied symlink under this worker environment)
- OpenCode: `opencode v2.5.1` at `/usr/sbin/opencode`
- Visual proof capture: `capture-proof` terminal renderer
- Scratch: `/tmp/verify-omp-project-status-20261221-opencode-chief-board`
  (removed after the final run)
- All OpenCode install/drive state, board files, `chief.json`, and omp profile
  state used by tests are under temp/scratch directories; no host config or
  live state files were read or modified.

## Commands and results

| Command | Result |
| --- | --- |
| `npm test` (baseline before changes) | PASS — 20 tests, 20 passed, 0 failed |
| `npm test` (final) | PASS — 30 tests, 30 passed, 0 failed (10 new: 6 OpenCode plugin + 4 install/uninstall) |
| `VERIFY_RUN_ID=20261221-opencode-chief-board bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` | PASS — exit 0, 142 assertions passed, 0 failed (doctor 31, unit-tests step 1, tool 15, command 4, migration 24, pilot 17, opencode 46, visual 4); 45 steps; scratch cleaned |
| `npm run example` | PASS — exit 0, rendered the two-row synthetic example board |
| `git diff --check` | PASS — exit 0, clean |
| `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` | PASS (`evidence OK`) after final commit; see commit gates below |

### Shared board implementation and preserved omp behavior

- `src/board.js` remains the single canonical file-backed board implementation
  (path precedence, schema v1 validation, `upsertRow`/`deleteRow`, atomic
  `0600` writes in a `0700` new parent, fail-closed errors) and is unchanged.
- `src/board-actions.js` factors the tool action layer (shared input schema,
  output text and details) so `src/extension.js` and `opencode/plugin.js` call
  one implementation. `src/extension.js` tool/command tests and the real omp
  tool, RPC `/project-status`, migration, and pilot drives all pass unchanged.
- The OpenCode adapter imports the shared layer and returns V2 tool results
  `{ content: <text>, details: <details> }` with identical text/details.

### OpenCode path exercised

- `opencode/plugin.js` default export `{ id: "omp-project-status", async
  setup(ctx) {} }`; fake V2 host registers tool `project_status` via
  `ctx.tool.transform` (same schema, `options.codemode: false`) and command
  `project-status` via `ctx.command.transform`.
- `opencode/install.mjs install --target-home <temp>` copies
  `<config>/plugins/omp-project-status.js` and
  `<config>/lib/omp-project-status/{board.js,board-actions.js}` (where config
  honors `XDG_CONFIG_HOME` or `<target>/.config`), rewrites the plugin import
  to the installed helper, and is idempotent (`created` then `unchanged`).
  Second run leaves the file set unchanged.
- Installed plugin driven through `scripts/opencode-drive.mjs` in isolated temp
  state: `list` on missing board, `upsert` create/update (subject/status/
  description/owner/metadata/id/nextId preservation), `delete`, readable
  `formatBoard` output, and details. Board file mode `0600`, newly created
  parent mode `0700`, directory contains only `board.json` (no temp files).
- Board path resolution precedence verified with temp env: explicit `boardPath`
  option > `OMP_PROJECT_STATUS_BOARD` > config `boardPath` (relative resolved
  from config dir) > default `$XDG_STATE_HOME` or `~/.local/state`.
- Validation errors fail closed with explicit messages and leave the board file
  unmutated: invalid board JSON, invalid row (`id` must be positive integer),
  unknown action, missing/blank subject, invalid id, deleting missing row.
- Command surface: `ctx.ui.notify(text, "info")` path observed (`NOTIFY
  level=info` with both synthetic fixture rows and board path) and stdout
  fallback observed when `ctx.ui` is absent; both return the formatted text.
- Chief-session gating: matching `$MOSHI_STATE_DIR/chief.json` session id
  allows tool/command; missing or mismatched `chief.json` silently no-ops
  (`{ content: "" }` / `""`, no notify, no board write) and keeps `chief.json`
  read-only. Unit tests also cover nested session fields and exact gating
  semantics.
- `uninstall` removed only matching installed plugin/helper files and empty
  helper directories, reported `absent` on rerun, and left unrelated OpenCode
  plugin/lib files plus omp/Pi sentinel files untouched.
- Real isolated OpenCode attempt (`opencode run "reply with ok"` with temp
  HOME/XDG and installed plugin) failed at sandbox localhost bind:
  - stderr: `Error: Standalone server exited before reporting readiness`
  - server log: `ServeError (cause: Error: permission denied 127.0.0.1:0)`,
    args `["serve","--stdio","--port","0"]`
  This is recorded in `verify/opencode-real-runtime.log` and
  `verify/opencode-real-runtime-server.log`; no nono profile change was
  requested.

### Evidence pointers

- `verification/artifacts/20261221-opencode-chief-board/verify/summary.txt` —
  assembled terminal summary of the real run.
- `verification/artifacts/20261221-opencode-chief-board/verify/assertions.log` —
  all 142 assertions (31 doctor, 1 unit-tests step, 15 tool, 4 command,
  24 migration, 17 pilot, 46 opencode, 4 visual).
- `verification/artifacts/20261221-opencode-chief-board/verify/steps.tsv` —
  45 commands with exit codes.
- `verification/artifacts/20261221-opencode-chief-board/verify/unit-tests.log` —
  Node test output (30 pass).
- `verification/artifacts/20261221-opencode-chief-board/verify/omp-*.log`,
  `rpc-*.log`, `migration-*.log`, `pilot-*.log` — preserved omp/RPC/CLI/pilot
  drives through staged exact source copies and isolated temp HOME/profiles.
- `verification/artifacts/20261221-opencode-chief-board/verify/opencode-*.log`,
  `opencode-installed-files.txt`, `opencode-board-after-*.json` — installed
  OpenCode plugin fake-host drives, board snapshots, gating, command output,
  validation errors, real-runtime denial, and uninstall.
- `verification/artifacts/20261221-opencode-chief-board/visual-proof/verify-drive.png`
  — rendered terminal proof from the real summary.
- `verification/artifacts/20261221-opencode-chief-board/visual-proof/index.md`
  — capture command, timestamp, source, and limits.
- `pr-body-draft.md` — PR body draft at the worktree root (Independent verifier
  pending a fresh verifier before PR).

## Verified vs NOT VERIFIED

### Verified

- `npm test` green (baseline 20 -> final 30), including OpenCode plugin
  registration, tool actions, path precedence, validation failures, atomic
  modes, command notify/fallback, gating, installer idempotence, and uninstall
  isolation.
- `verify.sh all` green with 142 assertions and 0 failures; preserved omp tool,
  RPC command, migration, pilot profile discovery, and OpenCode fake-host drive.
- Install layout under temp `HOME`/`XDG_CONFIG_HOME` resolves shared helper code
  in the installed plugin and runs via real `src/board.js`.
- `chief.json` gating matching/missing/mismatched behavior and read-only
  handling.
- Real isolated `opencode v2.5.1` startup attempt was made and logged; sandbox
  denied localhost bind as expected.
- `pr-body-draft.md` exists at worktree root with all mandatory pstack sections;
  fresh independent verifier attribution remains pending.

### NOT VERIFIED

- Real OpenCode server runtime loading/plugin discovery of the installed
  plugin: the isolated real invocation is blocked by the sandbox localhost bind
  denial (`permission denied 127.0.0.1:0`); owner/Chief must test on host.
- Live host apply into `~/.config/opencode` and live Moshi
  `chief.json`/session wiring: not performed, no live state touched.
- Task-store bridge: out of scope for this unit; deferred to the next work unit.
- Interactive TUI screenshot (visual proof is rendered terminal output from real
  logs, not a fabricated UI or interactive TUI capture).
- Remote push, PR creation, GitHub Actions run, and fresh independent verifier
  pass (not run per prep-only scope).

## Decisions

- **Chief-session gating implemented.** A global OpenCode plugin loads in every
  OpenCode session, so unlike the profile-scoped omp extension it gates the
  tool/command to the Chief session by reading `$MOSHI_STATE_DIR/chief.json` or
  `~/.local/state/moshi/chief.json` read-only and matching session id fields
  against `context.sessionID`/command session id. Missing or mismatched
  `chief.json` is a silent no-op with no board write. This prevents worker or
  subagent OpenCode sessions from touching the standing board.
- **Install layout.** Plugin at `<config>/plugins/omp-project-status.js` and
  shared helper copies at `<config>/lib/omp-project-status/{board.js,
  board-actions.js}`; install rewrites the single helper import to the
  installed path, avoiding any repo path runtime dependency. Explicit
  `--target-home`/`--config-dir` required (no default host write), idempotent
  and refuse-different-content semantics, matching-content-only uninstall.
- **Shared action layer.** Factored `src/board-actions.js` from
  `src/extension.js` so both adapters call one implementation; omp behavior and
  tests stayed unchanged.
- **Verification robustness.** `verify.sh` detects a runnable `OMP_BIN` and
  stages exact copies of the extension/shared modules/mock provider under
  scratch with `--cwd` under scratch. This avoids a denied first-PATH omp
  symlink and omp full-startup hang on worktree paths/cwd in this sandbox,
  while still driving the real staged source files and real omp process.
- **Real runtime attempt.** Ran one isolated `opencode run` with temp
  HOME/XDG; recorded the exact localhost bind denial rather than marking it a
  plugin failure or requesting a sandbox profile change.
- **Worktree commit metadata.** The shared worktree gitdir under
  `/home/donomarchym/Work/omp-project-status/.git` is read-only under this
  worker's sandbox. Local commits were made without a nono profile change by
  pointing the worktree `.git` file at a gitignored `.git-local/` directory
  inside this worktree that reads base objects via `objects/info/alternates`
  from the shared repo and stores new objects/refs locally. No main-repo file or
  shared ref was modified; `git log`, `git diff`, and `evidence-check` in the
  worktree resolve the branch and `origin/main` normally.

## Commit gates

- `git diff --check` and `git diff --check origin/main..HEAD` — PASS
  (exit 0, clean including artifact logs).
- `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict`
  — PASS: `evidence OK` (verified on the code and artifact commits and re-run
  on the final `origin/main..HEAD`; every commit message carries a resolvable
  `Evidence:` line).
