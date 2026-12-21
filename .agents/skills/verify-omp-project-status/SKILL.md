---
name: verify-omp-project-status
description: Drive the omp-project-status extension inside an isolated omp process, its RPC /project-status command, the Pi migration CLI round-trip, the installed OpenCode V2 server board plugin through a fake host, and the installed OpenCode V2 TUI project-status panel plugin through a fake TUI host, then capture rendered terminal visual proof. Use when changing src/board.js, src/board-actions.js, src/pi-todo.js, src/extension.js, opencode/plugin.js, opencode/install.mjs, opencode/tui/*, opencode/install-tui.mjs, bin/omp-project-status.mjs, or their state format.
---

# Verify omp-project-status

Drives the real surfaces: an isolated `omp` process loads `src/extension.js` (staged as an exact copy under scratch with `--cwd` under scratch, plus a runnable `OMP_BIN` detection) with an offline mock model provider and executes the `project_status` tool (upsert, list, update, delete); `omp --mode rpc` executes the registered `/project-status` command; the CLI runs `export-pi` -> board JSON -> `restore-pi` -> re-export on the synthetic Pi fixtures (including `--exclude-deleted`); `pilot/` scripts stage the Chief profile/launcher in a temp HOME, with real omp `--profile chief` extension auto-discovery; `opencode/install.mjs` installs the OpenCode V2 server board plugin into temp HOME/`XDG_*`, where a fake V2 host loads the installed plugin and drives `project_status`, `/project-status`, gating, and uninstall; and `opencode/install-tui.mjs` installs the separate OpenCode V2 TUI project-status panel plugin into its own `opencode-project-status` plugin directory, where a fake TUI host drives real `session.panel`/`app` slots, keymap toggle, auto-open, rendering/filtering, missing/malformed boards, watcher/session refresh, and uninstall. No network, no real provider key, no live `~/.pi`/`~/.omp`/`~/.config/opencode` access, and no writes outside the scratch directory and verification artifacts.

See "Does not cover" for the host Pi and interactive TUI limits.

## Launch

From the repository root, run doctor, unit tests, every feature, visual proof capture, and cleanup:

```sh
VERIFY_RUN_ID=<run-id> bash .agents/skills/verify-omp-project-status/scripts/verify.sh all
```

`<run-id>` names `verification/artifacts/<run-id>/`; for the OpenCode server board work unit use `20261221-opencode-board-chief-gating`, for the OpenCode TUI panel work unit use `20261221-opencode-project-status-tui`, for the TUI wrap/spacing follow-up use `20261221-opencode-project-status-wrap-spacing`, and for the TUI panel styling follow-up use `20261221-opencode-project-panel-styling`. Scratch lives at `${TMPDIR:-/tmp}/verify-omp-project-status-<run-id>` and is removed by `cleanup`. Evidence stays under `verification/artifacts/<run-id>/verify/` and `verification/artifacts/<run-id>/visual-proof/`.

Step-by-step:

```sh
bash .agents/skills/verify-omp-project-status/scripts/verify.sh doctor
bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive tool
bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive command
bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive migration
bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive pilot
bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive opencode
bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive opencode-tui
bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive visual-proof
bash .agents/skills/verify-omp-project-status/scripts/verify.sh cleanup
```

## Doctor

```sh
bash .agents/skills/verify-omp-project-status/scripts/verify.sh doctor
```

Read-only environment/repo check. Requires Node >= 22, a runnable `omp` (`OMP_BIN` override, else the first working of `omp` on `PATH`, `/usr/local/bin/omp`, `/usr/sbin/omp`), and `~/.agents/pstack/enforce/capture-proof` (override with `CAPTURE_PROOF`). Checks required repo files, `enforce/evidence-check.mjs` executable, `.pstack/evidence.yml` `strict: true`, workflow wiring, no `/home/` path in `src/`, `bin/`, or `opencode/`, and scratch outside the repo. Writes `verify/doctor.log` and `PASS`/`FAIL` lines to `verify/assertions.log`; exit 0 means worth driving.

## Drive

```sh
bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive [feature ...]
```

With no names, runs `tool`, `command`, `migration`, `pilot`, `opencode`, `opencode-tui`, `visual-proof` in that order. With names, runs only those features. Each feature appends to `verify/steps.tsv` and `verify/assertions.log`, then runs `scripts/checks.mjs` for structured assertions.

- `tool`: creates isolated `HOME`, `OMP_PROFILE=omp-project-status-verify-tool`, `OMP_PROJECT_STATUS_BOARD=<scratch>/state/board.json`, and `MOCK_LOG`. Stages exact copies of `src/extension.js`, `src/board.js`, `src/board-actions.js`, and `scripts/mock-model.mjs` into `<scratch>/staged/` and runs four real `omp --cwd <scratch>/tool-cwd --no-session --no-extensions -e <scratch>/staged/src/extension.js -e <scratch>/staged/mock-model.mjs --model mock/mock-model -p ...` processes. The mock provider emits a `toolCall` for `project_status` with `MOCK_TOOL_ARGS`; after omp executes the tool, the mock provider final text echoes the tool result (`TOOL_RESULT: ... MOCK_DONE`) to stdout and logs the context. Sequence: upsert row 1, list, update row 1, delete row 1. Checks stdout text, the mock provider `toolResult`, board JSON snapshots after each step, `0600` file in `0700` parent, and isolated profile state. Details in `features/extension-tool.md`.
- `command`: exports the synthetic Pi fixture to `<scratch>/state/command-board.json`, then `scripts/rpc-drive.mjs` starts `omp --mode rpc` with the extension and sends a `/project-status` prompt, capturing RPC events until `prompt_result`. Checks the notify payload contains the rendered board and both rows. Details in `features/extension-command.md`.
- `migration`: runs `bin/omp-project-status.mjs` export-pi (lossless and `--exclude-deleted`), show, restore-pi, re-export, plus the empty-session failure case; checks board JSON, Pi session JSONL shape, file modes, and round-trip equality. Details in `features/migration-cli.md`.
- `pilot`: invokes `pilot/stage-chief-profile.mjs` with no target and `/` (both must refuse without writing), stages into a temp HOME, injects drift to prove backup + restore, re-runs to prove idempotence, checks launcher argv/env with a fake omp binary, symlinks the staged extension copy into `<profile>/agent/extensions/`, and runs real `omp --profile chief --cwd <scratch>/pilot/cwd` with the mock provider to prove profile extension auto-discovery and a real `project_status` tool call. Details in `features/chief-pilot.md`.
- `opencode`: installs the OpenCode V2 server board plugin into temp `HOME`/`XDG_CONFIG_HOME` (`<config>/plugins/omp-project-status.js` plus `<config>/lib/omp-project-status/{board.js,board-actions.js}`), re-runs install for idempotence, then `scripts/opencode-drive.mjs` loads the installed plugin with a fake V2 host (`ctx.tool.transform`/`ctx.command.transform`) and drives `project_status` upsert/list/update/delete, validation errors, command notify/stdout fallback, and missing/mismatched/matching `chief.json` gating against real board files plus a real-shaped `examples/chief-state-regression.example.json` fixture where `ended[]`/`nextTask` session ids must be denied. Uninstall runs twice with unrelated OpenCode plus omp/Pi sentinel files present. Details in `features/opencode-board.md`.
- `opencode-tui`: installs the separate OpenCode V2 TUI project-status panel plugin into temp `HOME`/`XDG_CONFIG_HOME` at `<config>/plugins/opencode-project-status/{tui.js,status.js,runtime.js,board.js}`, re-runs install for idempotence, then `scripts/opencode-tui-drive.mjs` loads the installed `tui.js` default plugin with a fake TUI host (real `ui.slot` placement validation, reactive `ui.router.current`, `ui.panel.open/close/current`, `ui.toast`, `keymap.layer`, real-shaped `context.theme` semantic tokens) and drives `session.panel`/`app` slot registration, auto-open on session routes, `<leader>d` toggle, route/session changes, styled board-order rendering with header count/divider, distinct tone glyphs (`✓ ! ✗ ● ○`) and theme colors for representative rows plus pending/active/blocked/neutral rows, bold project name and muted detail segments, two-column hanging indent, blank-line project blocks, deleted/archived exclusion, reactive narrow/wide re-wrap without content loss, missing-theme fallback without hardcoded colors, missing/malformed boards, and watcher/session refresh. Uninstall runs twice and verifies server plugin/helper, unrelated TUI plugin directory, and omp/Pi sentinels survive. Details in `features/opencode-project-status-tui.md`.
- `visual-proof`: assembles `verify/summary.txt` from the real logs and renders `visual-proof/verify-drive.png` with `capture-proof terminal`; writes `visual-proof/index.md`; checks PNG magic/size and index.

## Evidence

Under `verification/artifacts/<run-id>/`:

- `verify/doctor.log` — environment and readiness checks.
- `verify/unit-tests.log` — `npm test` output (in `all`).
- `verify/steps.tsv` — timestamp, step name, exit code, exact command for every subprocess.
- `verify/assertions.log` — every PASS/FAIL assertion with a short detail.
- `verify/omp-upsert.log`, `omp-list.log`, `omp-update.log`, `omp-delete.log` — real omp print output including tool results.
- `verify/board-after-upsert.json`, `board-after-update.json`, `board-after-delete.json` — actual store snapshots.
- `verify/rpc-output.log`, `rpc-stderr.log` — raw RPC events for `/project-status`.
- `verify/migration-*.log` — CLI outputs and error case.
- `verify/opencode-*.log`, `verify/opencode-installed-files.txt`, `verify/opencode-board-after-*.json` — installed OpenCode server plugin fake-host runs, gating (including real-shaped `chief.json` ended/nextTask denial), command output, uninstall, and board snapshots; `opencode-real-runtime.log` plus `opencode-real-runtime-server.log` record the isolated real OpenCode runtime attempt (sandbox localhost bind denial in this environment).
- `verify/opencode-tui-*.log`, `verify/opencode-tui-installed-files.txt` — installed OpenCode TUI project-status panel plugin fake-TUI-host drive (slots, keymap, auto-open/toggle, styled theme-aware header/count/divider, tone glyphs/colors, bold name/muted detail with hanging indent, filtered/ordered wrapped blocks with blank separators, width re-wrap without content loss, missing-theme fallback, missing/malformed boards, watcher/session refresh), install idempotence, and uninstall cleanup/idempotence.
- `verify/summary.txt` — rendered source text assembled from the logs.
- `visual-proof/verify-drive.png` — rendered terminal proof of real output.
- `visual-proof/index.md` — file description, capture command, timestamp, limits.

Every check comes from a real `omp` process, CLI process, the installed OpenCode server plugin loaded by the fake V2 host, the installed OpenCode TUI panel plugin loaded by the fake TUI host, or the store file it wrote. The only simulated pieces are the model provider (`scripts/mock-model.mjs`), which calls real registered omp tools with fixed arguments, the OpenCode V2 server host shim (`scripts/opencode-drive.mjs`), and the OpenCode V2 TUI host shim (`scripts/opencode-tui-drive.mjs`, with `runtime.js` Node fallback primitives when host `solid-js`/`@opentui/solid` modules are absent); neither host shim makes network requests.

## Cleanup

```sh
bash .agents/skills/verify-omp-project-status/scripts/verify.sh cleanup
```

Removes only `${TMPDIR:-/tmp}/verify-omp-project-status-<run-id>`; it refuses a scratch path inside the repo. Artifacts under `verification/artifacts/<run-id>/` are never removed. `all` runs cleanup even when a feature fails.

## Helpers

- `.agents/skills/verify-omp-project-status/scripts/verify.sh` — entry point: `doctor`, `drive [feature ...]`, `all`, `cleanup`.
- `.agents/skills/verify-omp-project-status/scripts/mock-model.mjs` — offline mock omp provider extension (`@oh-my-pi/pi-ai/compat`), configured by `MOCK_TOOL_NAME`, `MOCK_TOOL_ARGS`, `MOCK_LOG`.
- `.agents/skills/verify-omp-project-status/scripts/rpc-drive.mjs` — spawns `$OMP_BIN` (or `omp`) `--mode rpc`, sends `/project-status`, writes raw event log and waits for `prompt_result`.
- `.agents/skills/verify-omp-project-status/scripts/opencode-drive.mjs` — fake OpenCode V2 server host shim: imports the installed plugin, registers through `ctx.tool.transform`/`ctx.command.transform`, and executes the tool/command with an isolated session id.
- `.agents/skills/verify-omp-project-status/scripts/opencode-tui-drive.mjs` — fake OpenCode V2 TUI host shim: imports the installed TUI `tui.js` default plugin, validates real slot placement/context APIs, drives session-route auto-open/toggle, renders the panel contribution, tests filtering/wrapping/project-block spacing/narrow-width re-wrap/empty/malformed/refresh.
- `.agents/skills/verify-omp-project-status/scripts/checks.mjs` — parses logs/snapshots and writes `PASS`/`FAIL` assertions for `tool`, `command`, `migration`, `pilot`, `opencode`, `opencode-tui`, `visual-proof`.
- `examples/pi-todo-session.example.jsonl` — tiny synthetic Pi session fixture with an old and a latest `rpiv-todo-state` snapshot plus unrelated entries.
- `examples/pi-todo-session-deleted.example.jsonl` — synthetic fixture with pending rows and `deleted` tombstones for `--exclude-deleted`.
- `pilot/stage-chief-profile.mjs`, `pilot/omp-chief`, `pilot/AGENTS.omp-chief.overlay.md` — temp-HOME Chief profile staging, unsandboxed launcher wrapper, proposed AGENTS overlay.
- `opencode/plugin.js`, `opencode/install.mjs` — OpenCode V2 server board plugin source and temp-target install/uninstall layout.
- `opencode/tui/{plugin.js,status.js,runtime.js}`, `opencode/install-tui.mjs` — separate OpenCode V2 TUI project-status panel plugin source and temp-target install/uninstall layout.
- `examples/board.example.json` — synthetic canonical board used by `npm run example`.
- Feature details live in `features/`: `extension-tool.md`, `extension-command.md`, `migration-cli.md`, `chief-pilot.md`, `opencode-board.md`, `opencode-project-status-tui.md`, `evidence-check.md`, with the map in `features/README.md`.

## Does not cover

- Real Pi `~/.pi` export/resume: the sandbox does not read Pi state, and Pi's own CLI touches `~/.pi` on startup. The restored JSONL shape is tested against the documented `rpiv-todo-state` entry contract; the actual Pi host resume is an owner-run host step (`docs/rollout.md`).
- Real `rpiv-todo` extension behavior: the repo deliberately leaves Pi tooling untouched; the verification proves only that the restored entry carries the expected `customType`, `data.tasks`, and `data.nextId`.
- Interactive TUI visual inspection: tool and command are driven headlessly (print mode and RPC notify); the rendered PNG is terminal proof from real output, not a screenshot of an interactive TUI window.
- Package-manager installation (`omp` plugin install/link), real model providers, and network access.
- Concurrent-writer locking: the store is atomic replace but single-writer/last-write-wins by design.
- Host apply of the Chief pilot: real `~/.omp` writes, real `/usr/sbin/omp` unsandboxed launch, Moshi `chief.json` source/session switching, live model/provider auth, MCP `goalie` merge, extension symlinks/copies from the default omp profile, and `~/.agents/AGENTS.md` overlay application are owner-run host steps documented in `docs/chief-pilot.md` and not executed by verification. The real omp profile extension discovery and temp HOME staging are verified; profile launcher invocation against `/usr/sbin/omp` and Moshi wiring are not.
- Real OpenCode server runtime loading of the installed board plugin and live `~/.config/opencode` apply: verification loads the installed plugin through a fake V2 host in temp HOME/`XDG_*` and attempts an isolated real `opencode run` (which fails at localhost bind in the sandbox: `permission denied 127.0.0.1:0`). Actual OpenCode server startup/plugin discovery and live Moshi `chief.json` gating remain owner host steps, NOT VERIFIED; the task-store bridge is a separate later work unit.
- Live OpenCode TUI runtime loading/render of the installed panel plugin and live `~/.config/opencode` apply: verification loads the installed TUI plugin through a fake TUI host in temp HOME/`XDG_*` and exercises the real `session.panel`, `app` slot, reactive router/panel, and keymap APIs; it does not launch an interactive TUI. Host panel selection is in-memory, so auto-open/persistence behavior is verified through the reactive app-slot effect/route contract rather than a live OpenCode window. Live TUI discovery, renderer layout, and owner host apply remain NOT VERIFIED here.
