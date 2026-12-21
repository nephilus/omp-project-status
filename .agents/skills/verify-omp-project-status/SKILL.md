---
name: verify-omp-project-status
description: Drive the omp-project-status extension inside an isolated omp process, its RPC /project-status command, the Pi migration CLI round-trip, and the Chief pilot staging scripts, then capture rendered terminal visual proof. Use when changing src/board.js, src/board-actions.js, src/pi-todo.js, src/extension.js, bin/omp-project-status.mjs, pilot/, or their state format.
---

# Verify omp-project-status

Drives the real surfaces: an isolated `omp` process loads `src/extension.js` (staged as an exact copy under scratch with `--cwd` under scratch, plus a runnable `OMP_BIN` detection) with an offline mock model provider and executes the `project_status` tool (upsert, list, update, delete); `omp --mode rpc` executes the registered `/project-status` command; the CLI runs `export-pi` -> board JSON -> `restore-pi` -> re-export on the synthetic Pi fixtures (including `--exclude-deleted`); and `pilot/` scripts stage the Chief profile/launcher in a temp HOME, with real omp `--profile chief` extension auto-discovery. No network, no real provider key, no live `~/.pi`/`~/.omp`/`~/.config` access, and no writes outside the scratch directory and verification artifacts.

The OpenCode V2 server board plugin and TUI panel live in the separate `nephilus/opencode-project-status` repository and are not verified here.

See "Does not cover" for the host Pi and interactive TUI limits.

## Launch

From the repository root, run doctor, unit tests, every feature, visual proof capture, and cleanup:

```sh
VERIFY_RUN_ID=<run-id> bash .agents/skills/verify-omp-project-status/scripts/verify.sh all
```

`<run-id>` names `verification/artifacts/<run-id>/`; use `20261221-omp-only-split` for the omp-only split work unit. Scratch lives at `${TMPDIR:-/tmp}/verify-omp-project-status-<run-id>` and is removed by `cleanup`. Evidence stays under `verification/artifacts/<run-id>/verify/` and `verification/artifacts/<run-id>/visual-proof/`.

Step-by-step:

```sh
bash .agents/skills/verify-omp-project-status/scripts/verify.sh doctor
bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive tool
bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive command
bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive migration
bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive pilot
bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive visual-proof
bash .agents/skills/verify-omp-project-status/scripts/verify.sh cleanup
```

## Doctor

```sh
bash .agents/skills/verify-omp-project-status/scripts/verify.sh doctor
```

Read-only environment/repo check. Requires Node >= 22, a runnable `omp` (`OMP_BIN` override, else the first working of `omp` on `PATH`, `/usr/local/bin/omp`, `/usr/sbin/omp`), and `~/.agents/pstack/enforce/capture-proof` (override with `CAPTURE_PROOF`). Checks required repo files, `enforce/evidence-check.mjs` executable, `.pstack/evidence.yml` `strict: true`, workflow wiring, no `/home/` path in `src/` or `bin/`, and scratch outside the repo. Writes `verify/doctor.log` and `PASS`/`FAIL` lines to `verify/assertions.log`; exit 0 means worth driving.

## Drive

```sh
bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive [feature ...]
```

With no names, runs `tool`, `command`, `migration`, `pilot`, `visual-proof` in that order. With names, runs only those features. Each feature appends to `verify/steps.tsv` and `verify/assertions.log`, then runs `scripts/checks.mjs` for structured assertions.

- `tool`: creates isolated `HOME`, `OMP_PROFILE=omp-project-status-verify-tool`, `OMP_PROJECT_STATUS_BOARD=<scratch>/state/board.json`, and `MOCK_LOG`. Stages exact copies of `src/extension.js`, `src/board.js`, `src/board-actions.js`, `src/board-history.js`, and `scripts/mock-model.mjs` into `<scratch>/staged/` and runs four real `omp --cwd <scratch>/tool-cwd --no-session --no-extensions -e <scratch>/staged/src/extension.js -e <scratch>/staged/mock-model.mjs --model mock/mock-model -p ...` processes. The mock provider emits a `toolCall` for `project_status` with `MOCK_TOOL_ARGS`; after omp executes the tool, the mock provider final text echoes the tool result (`TOOL_RESULT: ... MOCK_DONE`) to stdout and logs the context. Sequence: upsert row 1, list, update row 1, delete row 1. Checks stdout text, the mock provider `toolResult`, board JSON snapshots after each step, `0600` file in `0700` parent, isolated profile state, and `board-history.db` beside the scratch board (one row per tool mutation plus 120-mutation pruning via `scripts/history-drive.mjs`). Details in `features/extension-tool.md` and `features/board-history.md`.
- `command`: exports the synthetic Pi fixture to `<scratch>/state/command-board.json`, then `scripts/rpc-drive.mjs` starts `omp --mode rpc` with the extension and sends a `/project-status` prompt, capturing RPC events until `prompt_result`. Checks the notify payload contains the rendered board and both rows. Details in `features/extension-command.md`.
- `migration`: runs `bin/omp-project-status.mjs` export-pi (lossless and `--exclude-deleted`), show, restore-pi, re-export, plus the empty-session failure case; checks board JSON, Pi session JSONL shape, file modes, and round-trip equality. Details in `features/migration-cli.md`.
- `pilot`: invokes `pilot/stage-chief-profile.mjs` with no target and `/` (both must refuse without writing), stages into a temp HOME, injects drift to prove backup + restore, re-runs to prove idempotence, checks launcher argv/env with a fake omp binary, symlinks the staged extension copy into `<profile>/agent/extensions/`, and runs real `omp --profile chief --cwd <scratch>/pilot/cwd` with the mock provider to prove profile extension auto-discovery and a real `project_status` tool call. Details in `features/chief-pilot.md`.
- `visual-proof`: assembles `verify/summary.txt` from the real logs and renders `visual-proof/verify-drive.png` with `capture-proof terminal`; writes `visual-proof/index.md`; checks PNG magic/size and index.

## Evidence

Under `verification/artifacts/<run-id>/`:

- `verify/doctor.log` — environment and readiness checks.
- `verify/unit-tests.log` — `npm test` output (in `all`).
- `verify/steps.tsv` — timestamp, step name, exit code, exact command for every subprocess.
- `verify/assertions.log` — every PASS/FAIL assertion with a short detail.
- `verify/omp-upsert.log`, `omp-list.log`, `omp-update.log`, `omp-delete.log` — real omp print output including tool results.
- `verify/board-after-upsert.json`, `board-after-update.json`, `board-after-delete.json` — actual store snapshots.
- `verify/board-history-tool.json`, `board-history-prune.json`, `board-history-command.json`, `board-history-migration.json`, `history-prune-120.log` — SQLite history dumps and 120-mutation prune summary.
- `verify/rpc-output.log`, `rpc-stderr.log` — raw RPC events for `/project-status`.
- `verify/migration-*.log` — CLI outputs and error case.
- `verify/summary.txt` — rendered source text assembled from the logs.
- `visual-proof/verify-drive.png` — rendered terminal proof of real output.
- `visual-proof/index.md` — file description, capture command, timestamp, limits.

Every check comes from a real `omp` process, CLI process, or the store file it wrote. The only simulated piece is the model provider (`scripts/mock-model.mjs`), which calls real registered omp tools with fixed arguments and makes no network requests.

## Cleanup

```sh
bash .agents/skills/verify-omp-project-status/scripts/verify.sh cleanup
```

Removes only `${TMPDIR:-/tmp}/verify-omp-project-status-<run-id>`; it refuses a scratch path inside the repo. Artifacts under `verification/artifacts/<run-id>/` are never removed. `all` runs cleanup even when a feature fails.

## Helpers

- `.agents/skills/verify-omp-project-status/scripts/verify.sh` — entry point: `doctor`, `drive [feature ...]`, `all`, `cleanup`.
- `.agents/skills/verify-omp-project-status/scripts/mock-model.mjs` — offline mock omp provider extension (`@oh-my-pi/pi-ai/compat`), configured by `MOCK_TOOL_NAME`, `MOCK_TOOL_ARGS`, `MOCK_LOG`.
- `.agents/skills/verify-omp-project-status/scripts/rpc-drive.mjs` — spawns `$OMP_BIN` (or `omp`) `--mode rpc`, sends `/project-status`, writes raw event log and waits for `prompt_result`.
- `.agents/skills/verify-omp-project-status/scripts/checks.mjs` — parses logs/snapshots and SQLite history and writes `PASS`/`FAIL` assertions for `tool`, `command`, `migration`, `pilot`, `visual-proof`.
- `.agents/skills/verify-omp-project-status/scripts/history-drive.mjs` — performs 120 real board upserts into scratch to prove history pruning.
- `examples/pi-todo-session.example.jsonl` — tiny synthetic Pi session fixture with an old and a latest `rpiv-todo-state` snapshot plus unrelated entries.
- `examples/pi-todo-session-deleted.example.jsonl` — synthetic fixture with pending rows and `deleted` tombstones for `--exclude-deleted`.
- `pilot/stage-chief-profile.mjs`, `pilot/omp-chief`, `pilot/AGENTS.omp-chief.overlay.md` — temp-HOME Chief profile staging, unsandboxed launcher wrapper, proposed AGENTS overlay.
- `examples/board.example.json` — synthetic canonical board used by `npm run example`.
- Feature details live in `features/`: `extension-tool.md`, `extension-command.md`, `migration-cli.md`, `board-history.md`, `chief-pilot.md`, `evidence-check.md`, with the map in `features/README.md`.

## Does not cover

- Real Pi `~/.pi` export/resume: the sandbox does not read Pi state, and Pi's own CLI touches `~/.pi` on startup. The restored JSONL shape is tested against the documented `rpiv-todo-state` entry contract; the actual Pi host resume is an owner-run host step (`docs/rollout.md`).
- Real `rpiv-todo` extension behavior: the repo deliberately leaves Pi tooling untouched; the verification proves only that the restored entry carries the expected `customType`, `data.tasks`, and `data.nextId`.
- Interactive TUI visual inspection: tool and command are driven headlessly (print mode and RPC notify); the rendered PNG is terminal proof from real output, not a screenshot of an interactive TUI window.
- Package-manager installation (`omp` plugin install/link), real model providers, and network access.
- Concurrent-writer locking: the store is atomic replace but single-writer/last-write-wins by design.
- Host apply of the Chief pilot: real `~/.omp` writes, real `/usr/sbin/omp` unsandboxed launch, Moshi `chief.json` source/session switching, live model/provider auth, MCP `goalie` merge, extension symlinks/copies from the default omp profile, and `~/.agents/AGENTS.md` overlay application are owner-run host steps documented in `docs/chief-pilot.md` and not executed by verification. The real omp profile extension discovery and temp HOME staging are verified; profile launcher invocation against `/usr/sbin/omp` and Moshi wiring are not.
- OpenCode V2 server board plugin and TUI panel: moved to `nephilus/opencode-project-status`; this repo has no `opencode/` adapter, tests, or verify drives. Live `~/.config/opencode` state is untouched and out of scope.
