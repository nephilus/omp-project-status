# feat(opencode): add board plugin for Chief standing project board

## Finish condition

OpenCode V2 board plugin and explicit temp-target install/uninstall for the same
file-backed standing board as the omp `project_status` extension: shared
`src/board.js` store, tool `project_status` (`list`, `upsert`, `delete`) and
`/project-status` command, Chief-session gating, tests plus isolated fake V2
host drive, docs, report, and rendered terminal visual proof; local commits only,
no live config/state touched.

## Why

Work unit 2 of the OpenCode Chief gaps needs an OpenCode Chief to read and
update the same standing project board file that the omp extension uses, without
duplicating board validation/atomic-write logic or allowing global OpenCode
worker sessions to mutate the Chief board. A task-store bridge is a separate
later unit.

## What changed

Added `opencode/plugin.js` (OpenCode V2 `{ id, setup }` adapter registering
`project_status` and `/project-status` with read-only `chief.json` session
gating), `opencode/install.mjs` (explicit-target idempotent install/uninstall
into `<config>/plugins/omp-project-status.js` plus shared helper copies under
`<config>/lib/omp-project-status/`), shared `src/board-actions.js` reused by
`src/extension.js`, unit tests under `test/`, a fake V2 host drive
(`scripts/opencode-drive.mjs` + `verify.sh drive opencode`), updated README,
`docs/chief-pilot.md`, and verification skill/feature docs.

## Scope

Deliberately does not switch Chief, install into live `~/.config/opencode`,
read/write live `~/.local/state/omp-project-status/board.json`, `~/.pi`,
`~/.moshi`, or live Chief state, bridge Moshi task records, push, or open a PR.

## Tradeoffs

- Chief-session gating is implemented (missing/mismatched `chief.json` is a
  silent no-op) because a global OpenCode plugin loads for every session and
  unlike omp profiles cannot enforce Chief-only loading by placement alone.
- Install uses explicit `--target-home`/`--config-dir` and refuses differing
  existing files rather than overwriting; upgrades require an explicit future
  replace path instead of silent overwrite.
- Verification stages exact source copies under scratch with scratch `--cwd`
  and runnable `OMP_BIN` detection to work around a denied PATH omp symlink and
  worktree scan hang in this sandbox; production code and old tests unchanged.

## Blast Radius

Shared `src/board-actions.js` refactor affects the omp extension path; all
existing board/extension/CLI/Pi tests and real omp tool/RPC/migration/pilot
drives still pass. New OpenCode files are additive and install only on explicit
target. Live host files are untouched; no network/daemon/new runtime deps.

## Verification

- artifact: `verification/artifacts/20261221-opencode-chief-board/report.md` — builder report with commands, exit codes, counts, decisions, and NOT VERIFIED limits
- artifact: `verification/artifacts/20261221-opencode-chief-board/verify/assertions.log` — 142 PASS, 0 FAIL assertions including 46 OpenCode assertions
- artifact: `verification/artifacts/20261221-opencode-chief-board/verify/unit-tests.log` — 30 tests, 30 passed, 0 failed (baseline 20 before changes)
- command: `npm test` — 30 tests, 30 passed, 0 failed
- command: `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` — `evidence OK` after final commit
- command: `env VERIFY_RUN_ID=20261221-opencode-chief-board bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` — exit 0, 142 assertions passed, 0 failed; preserved omp/RPC/migration/pilot + OpenCode fake-host drive; scratch cleaned

## Visual proof

- visual: `verification/artifacts/20261221-opencode-chief-board/visual-proof/verify-drive.png` — rendered terminal proof of real verification outputs including installed OpenCode plugin drive, gating, uninstall, and isolated real-runtime denial; captured with `capture-proof terminal` from `verify/summary.txt` on 2026-12-20T21:05:23Z; limits: headless/fake-host output, not an interactive TUI screenshot; live OpenCode server loading is NOT VERIFIED due sandbox localhost bind denial (`permission denied 127.0.0.1:0`)

## Independent verifier

- agent/session: pending fresh independent verifier (not run in this prep-only work unit; required before opening PR)
- verdict: pending

## Deferrals

Task-store bridge (next work unit); live OpenCode server runtime plugin loading and host apply into `~/.config/opencode`; live Moshi `chief.json` session/source wiring; fresh independent verifier pass; remote push/PR/CI. All documented as NOT VERIFIED/owner steps in the report.

## Layer

Layer 1 repo adapter/shared code and docs, plus layer 2 mechanical verification/evidence gates.
