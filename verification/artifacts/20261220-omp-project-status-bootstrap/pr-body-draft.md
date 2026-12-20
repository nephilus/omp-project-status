# feat(omp-project-status): bootstrap extension and Pi migration CLI

## Finish condition

A public, MIT-licensed `omp-project-status` repo with a static file-backed project status board omp extension (`project_status` tool and `/project-status` command), a Pi `rpiv-todo` session export/restore CLI, canonical board state, tests, docs, a runnable example, and pstack readiness/verification scaffolding. Extension and migration paths are exercised in isolated state; no personal board content or real `~/.pi` state is read or committed.

## Why

The Chief standing project board currently lives only in Pi `rpiv-todo` session state. Moving to omp needs a readable, atomically written board file that an omp extension can update and a CLI that migrates existing Pi snapshots both ways without touching Pi tooling.

## What changed

Added the omp extension in `src/extension.js` (tool and command, no shadowing of native `todo`), canonical board store in `src/board.js`, Pi snapshot conversion in `src/pi-todo.js`, CLI in `bin/omp-project-status.mjs`, tests under `test/`, synthetic fixtures under `examples/`, rollout/rollback runbook in `docs/rollout.md`, and pstack gates under `.pstack/`, `enforce/`, `.github/`, and `.agents/skills/verify-omp-project-status/`.

## Scope

Deliberately does not touch Pi tooling or real `~/.pi`/`~/.omp`/`~/.moshi` host state, does not run live host migration or Pi resume, does not install via a package manager, and does not push or create the PR in this branch.

## Tradeoffs

- Pi migration is a standalone CLI rather than an in-process omp-to-Pi bridge, so Pi extension behavior stays untouched and the host resume step remains an owner-run rollout action.
- Board writes are atomic replace with last-write-wins semantics; concurrent-writer locking was rejected as unnecessary for the single-Chief board.

## Blast Radius

New standalone repo; no existing runtime code or host files are modified. Effects are limited to the isolated scratch state used by tests and verification. Checked with unit tests, real omp print-mode and RPC drives, migration CLI round-trip/error path, repo readiness gates, and commit evidence checks.

## Verification

- artifact: `verification/artifacts/20261220-omp-project-status-bootstrap/report.md` — builder report with commands, real extension/migration evidence, and NOT VERIFIED limits
- artifact: `verification/artifacts/20261220-omp-project-status-bootstrap/verify/assertions.log` — 60 PASS, 0 FAIL assertions from the isolated verify run
- command: `npm test` — 17 tests, 17 passed, 0 failed
- command: `npm run example` — exit 0, renders the two-row synthetic example board
- command: `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` — `evidence OK`
- command: `bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` — doctor, tool, command, migration, and visual-proof steps passed with isolated scratch cleaned

## Visual proof

- visual: `verification/artifacts/20261220-omp-project-status-bootstrap/visual-proof/verify-drive.png` — rendered terminal proof of real omp, RPC, migration, and snapshot outputs; captured 2026-12-20T11:04:02Z with `capture-proof terminal` from `verify/summary.txt`; limits: headless print/RPC/CLI output, not an interactive TUI screenshot, host Pi resume not run

## Independent verifier

- agent/session: pending — fresh independent verifier r2 that did not author this change (r1 verifier report is preserved untracked at `verification/artifacts/20261220-omp-project-status-bootstrap/verifier-report.md`; r1 failed only for the missing PR body draft)
- verdict: pending — fresh verifier r2 must replace this line with pass or fail after re-verifying; do not treat this draft as verified until then

## Deferrals

Live host Pi export/resume against real `~/.pi` state, package-manager installation, interactive TUI screenshot, and remote push/PR/CI run are deferred to owner-run rollout steps and documented as NOT VERIFIED in the builder report.

## Layer

Layer 1 repo/extension code and docs, plus layer 2 mechanical gates in `enforce/evidence-check.mjs`, `.pstack/evidence.yml`, and `.github/workflows/evidence.yml`.
