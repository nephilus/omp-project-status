# omp-project-status bootstrap verification report

Run ID: `20261220-omp-project-status-bootstrap`
Date: 2026-12-20
Branch: `feat/omp-project-status` from `origin/main`

## Finish condition

A public, MIT-licensed `omp-project-status` repo containing a small omp extension for a static file-backed project status board, a Pi rpiv-todo JSONL export/restore CLI, tests, docs, a runnable example, and pstack readiness/verification scaffolding. The extension and migration path are exercised in isolated state; no personal board content or real `~/.pi` state is read or committed.

## Environment

- Node: `v26.13.1`
- omp: `omp/19.5.1` at `/usr/local/bin/omp`
- Visual proof capture: `capture-proof` terminal renderer
- Scratch: `/tmp/verify-omp-project-status-20261220-omp-project-status-bootstrap` (removed after the final run)
- All omp/profile/home state used by verification is under the run scratch directory; no host Pi or omp state is modified.

## Commands and results

| Command | Result |
| --- | --- |
| `npm test` | PASS — 17 tests, 17 passed, 0 failed |
| `VERIFY_RUN_ID=20261220-omp-project-status-bootstrap bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` | PASS — 60 assertions passed, 0 failed (doctor 22, unit-tests step 1, tool 15, command 4, migration 14, visual 4); scratch cleaned |
| `npm run example` | PASS — exit 0, rendered the two-row synthetic example board |
| `bash <owner-home>/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh .` | PASS — `READY` (15 PASS lines, 0 failures) |
| `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` | PASS — checked after committing; see final gate section below |

### Real extension path exercised

- Loaded `src/extension.js` in omp with an isolated `HOME`, isolated `OMP_PROFILE`, workspace-local omp profile state, and a mock provider that emits real `project_status` tool calls.
- Verified `upsert`, `list`, `update` (metadata/owner preservation), and `delete` through the actual omp tool path, including the mock provider receiving an omp `toolResult`.
- Verified the canonical board JSON written under the isolated state path and modes: board file `0600`, newly created parent directory `0700`.
- Verified `/project-status` registration and execution in omp RPC mode: the command produced a `notify` event containing both synthetic rows and the board path, and returned a `prompt_result` without invoking the model.
- Verified migration CLI (`export-pi`, `show`, `restore-pi`, re-export) on the synthetic `examples/pi-todo-session.example.jsonl` fixture: rows, metadata, and `nextId` survive Pi -> canonical board -> Pi snapshot -> canonical board; output file/session modes are `0600` in a `0700` parent; malformed/empty Pi sessions exit non-zero with an explicit message.

### Evidence pointers

- `verification/artifacts/20261220-omp-project-status-bootstrap/verify/summary.txt` — assembled terminal summary of the real run.
- `verification/artifacts/20261220-omp-project-status-bootstrap/verify/assertions.log` — all 60 assertions.
- `verification/artifacts/20261220-omp-project-status-bootstrap/verify/steps.tsv` — command/exit log.
- `verification/artifacts/20261220-omp-project-status-bootstrap/verify/unit-tests.log` — Node test output.
- `verification/artifacts/20261220-omp-project-status-bootstrap/verify/omp-upsert.log`, `omp-list.log`, `omp-update.log`, `omp-delete.log` — real omp print-mode tool runs.
- `verification/artifacts/20261220-omp-project-status-bootstrap/verify/rpc-output.log` — RPC mode events for `/project-status`.
- `verification/artifacts/20261220-omp-project-status-bootstrap/verify/board-after-upsert.json`, `board-after-update.json`, `board-after-delete.json` — observed canonical JSON state.
- `verification/artifacts/20261220-omp-project-status-bootstrap/verify/migration-*.log` — migration CLI runs and error path.
- `verification/artifacts/20261220-omp-project-status-bootstrap/visual-proof/verify-drive.png` — rendered terminal proof from the real run.
- `verification/artifacts/20261220-omp-project-status-bootstrap/visual-proof/index.md` — capture command, timestamp, and limits.
- `verification/artifacts/20261220-omp-project-status-bootstrap/pr-body-draft.md` — PR body draft based on `.github/pull_request_template.md` (Independent verifier section pending fresh r2 verifier).

## r1 verifier fix

The r1 independent verifier returned FAIL with a single blocker: no PR body draft existed. Added `pr-body-draft.md` with all template sections filled from the committed evidence above; its Independent verifier section stays honestly pending until a fresh r2 verifier fills its agent and verdict and validates it with `evidence-check pr`. Also tightened the `docs/rollout.md` wording about `export-pi` snapshot selection to match the implementation. The r1 verifier report remains untracked at `verification/artifacts/20261220-omp-project-status-bootstrap/verifier-report.md`, untouched, for the r2 verifier.

Artifacts redact the owner home path as `<owner-home>`. No personal board content is committed; all test data is synthetic.

## NOT VERIFIED

- Real host migration from the live Pi session JSONL / current rpiv-todo board (`~/.pi` was deliberately not read in this sandbox). Only the synthetic fixture was used; run the export outside the sandbox during rollout.
- Actual Pi startup/resume with the restored Pi-loadable snapshot in a live Pi environment. `restore-pi` emits a synthetic `cast`/`session` JSONL header plus a `rpiv-todo-state` entry and leaves Pi's existing rpiv-todo extension untouched; `docs/rollout.md` documents the `pi --resume` caveat and fallback.
- Interactive TUI visual rendering of the command/overlay. Verification used headless omp print mode, RPC mode, and a rendered terminal proof PNG; no interactive terminal screenshot was captured.
- Automatic installation through an omp package-manager flow based on the `pi.extensions` manifest. The extension was loaded by explicit path in verification.
- Remote git push, PR creation, and GitHub Actions execution. Per the brief, changes are committed locally only; no push or `gh` actions were run.

## Decisions

- Extension API: `project_status` tool with `list | upsert | delete` plus `/project-status` command; omp's native `todo` tool is not overridden or shadowed.
- Board file selection precedence: explicit `boardPath` option → `OMP_PROJECT_STATUS_BOARD` → `OMP_PROJECT_STATUS_CONFIG` (or `~/.config/omp-project-status/config.json`) `boardPath` → default `~/.local/state/omp-project-status/board.json`.
- Canonical board JSON: readable schema version 1 with `updatedAt`, `nextId`, and rows (`id`, `subject`, `status`, `description`, `owner`, `metadata`, `updatedAt`); atomic writes with `0600` files and `0700` newly created parent directories.
- Pi migration remains a CLI/helper only; Pi tooling is untouched.

## Commit gates

- `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` — PASS (`evidence OK`), checked against final `origin/main..HEAD` with strict mode.
- `bash <owner-home>/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh .` — `READY` (see above).
- `bash <owner-home>/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh . --ship` — `READY` (ship mode).
