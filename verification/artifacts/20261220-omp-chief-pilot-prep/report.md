# omp Chief pilot swap and rollback package report

Run ID: `20261220-omp-chief-pilot-prep`
Date: 2026-12-20
Branch: `feat/chief-pilot-prep` from `origin/main` (`351dd65a45d6143a78b34fbeac9cbd67f21059a4`)

## Finish condition

A local commit on the new branch with complete evidence under `verification/artifacts/20261220-omp-chief-pilot-prep/` (`report.md`, `decisions.tsv`, verify logs, real visual proof PNG + index, PR body draft) and a clear portability/rollback matrix covering what is SEAMLESS, what NEEDS ADAPTER/STAGING, what is NOT PORTABLE, exact host rollout/rollback steps, and what remains NOT VERIFIED until host apply. No live Pi/omp/Moshi/host state was changed; no push or PR.

## Environment

- Node: `v26.13.1`
- omp: `omp/19.5.1` via `/usr/local/bin/omp` shim; real omp binary at `/usr/sbin/omp`
- Installed Pi: 1.10.0 (`pi --session <path|id>` confirmed; `--resume/-r` is the picker)
- Visual proof capture: `capture-proof` terminal renderer
- Scratch: `/var/tmp/verify-omp-project-status-20261220-omp-chief-pilot-prep` (removed after final run)
- All omp/profile/home state used by verification is under the run scratch directory; no host Pi, omp, Moshi, or `~/.agents/AGENTS.md` state was modified. `~/.pi`, `~/.moshi`, and `~/.config/pi` were not inspected.

## Verifier round 1 and follow-up fix

- Fresh independent verifier r1 (`omp:01a293cc-e99b`) returned **FAIL**: checklist **12 PASS, 1 FAIL**; see `verifier-report.md` (preserved, committed in `8da55aa`).
- Sole blocker: `pr-body.md` `## Verification` had two env-assignment-prefixed `command:` items; `enforce/evidence-check.mjs pr` resolves the first token, so `TMPDIR=/var/tmp npm test` failed as a missing path and `VERIFY_RUN_ID=...` failed as a command not on PATH. All implementation, docs, staging, tests, PNG, and other evidence passed independently.
- Local follow-up fix: prefixed both commands with `env ` (`env TMPDIR=/var/tmp npm test`, `env VERIFY_RUN_ID=20261220-omp-chief-pilot-prep TMPDIR=/var/tmp bash .agents/skills/verify-omp-project-status/scripts/verify.sh all`). Simulated-filled-verdict copy of `pr-body.md` passes `node enforce/evidence-check.mjs pr --repo . --body <copy>` with `evidence OK`, exit 0.
- Verifier r2 is pending; `pr-body.md` keeps the Independent verifier section pending and this report does not claim independent verification. No production code, tests, or docs changed beyond `pr-body.md`, this report, and `decisions.tsv`.

## Commands and results

| Command | Result |
| --- | --- |
| `env TMPDIR=/var/tmp npm test` | PASS — 20 tests, 20 passed, 0 failed |
| `env VERIFY_RUN_ID=20261220-omp-chief-pilot-prep TMPDIR=/var/tmp bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` | PASS — 92 assertions passed, 0 failed (doctor 27, unit-tests step 1, tool 15, command 4, migration 24, pilot 17, visual 4); scratch cleaned |
| `node enforce/evidence-check.mjs pr --repo . --body /var/tmp/pr-body-sim-r2.md` (copy of `pr-body.md` with simulated filled verifier verdict; not committed) | PASS — `evidence OK`, exit 0 |
| `node enforce/evidence-check.mjs pr --repo . --body verification/artifacts/20261220-omp-chief-pilot-prep/pr-body.md` | Expected FAIL only on pending verifier section (not pass); command items now resolve |
| `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` | PASS after commit — checked against final `origin/main..HEAD` |
| `git diff --check` | PASS — no whitespace errors |
| `bash <owner-home>/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh .` | See final gate note below |

### Board portability

- Added `export-pi --exclude-deleted` in `bin/omp-project-status.mjs` / `src/pi-todo.js`: drops rows whose status is `deleted` while preserving remaining ids and `nextId`; default export stays lossless.
- Added fixture `examples/pi-todo-session-deleted.example.jsonl` (pending rows ids 1, 2 + deleted tombstones ids 11, 12, `nextId=18`) and unit tests in `test/pi-todo.test.js`, `test/cli.test.js`.
- Verified lossless export (4 rows), filtered export (2 rows, ids [1, 2], nextId 18), `show` output without tombstones, `restore-pi` filtered snapshot (2 rows, nextId 18), and filtered re-export round trip.

### Rollback runbook

- Updated `docs/rollout.md` and README: raw Pi session backup + lossless export + recommended `--exclude-deleted` board export; rollback uses `restore-pi --out <file> --cwd <dir>` then confirmed `pi --session <file>`, noting `--resume` is the picker.
- `docs/chief-pilot.md` covers backup/restore of board JSON, Pi session untouched, stop/start Chief semantics, and what host actions must be reversed.

### Profile and launcher staging (no live writes)

- Added executable `pilot/stage-chief-profile.mjs`:
  - requires explicit `--target-home <dir>` or `--profile-dir <dir>`; no implicit real HOME writes
  - refuses `--target-home /` and unsafe/non-directory/symlink targets
  - stages `config.yml` only (0600 in 0700 agent dir), atomic write, backs up differing existing config to `config.yml.bak-<UTC>` (0600), idempotent "unchanged" on identical content
  - config: `modelRoles.default: litellm/deepseek-flash:high`, `compaction.enabled: true`, `thresholdTokens: 225000`, `keepRecentTokens: 20000`, `autoContinue: false`, `asyncEnabled: false`, `idleEnabled: false`, `midTurnEnabled: true`, `memory.backend: off`; no `reserveTokens` trap, no MCP/models/auth files
- Added executable `pilot/omp-chief`: unsandboxed `/usr/sbin/omp --profile chief` wrapper with `NONO_NO_PROXY=1`; not a worker PATH replacement.
- Added `pilot/AGENTS.omp-chief.overlay.md`: exact proposed `~/.agents/AGENTS.md` delta for omp refs; not applied live.
- Verified with isolated temp HOME (real staging, drift backup/restore, idempotence), fake omp binary for launcher argv/env, and **real `omp --profile chief`** with `src/extension.js` symlinked at `<profile>/agent/extensions/omp-project-status.js` + offline mock model: real `project_status` upsert succeeded, proving named-profile extension auto-discovery.

### Portability matrix summary

See `docs/chief-pilot.md` for the full table and host checklist.

- **SEAMLESS**: shared `~/.agents/AGENTS.md` + `~/.agents/skills` auto-load (per Chief probe); `~/.moshi/chief/AGENTS.md`, `HANDOFF.md`, `MEMORY.md`, `chief-ops` state, readable board file, Moshi tasks/timers/`chief.json` survive; Pi session stays untouched.
- **NEEDS ADAPTER/STAGING**: Pi-specific AGENTS rules (`TaskCreate/TaskUpdate/TaskList` -> omp native `todo` + Moshi task; rpiv-todo standing board `todo` -> `project_status` file board; `chief-handoff` auto trigger -> dual-harness adapter separate unit; teardown `hc kill`/`hc rm` remains Moshi); stage `omp-project-status` extension into chief profile; copy/symlink needed Moshi/herdr/credgate extensions at host apply; merge Pi `goalie` MCP into chief profile without printing secrets/personal IDs; provider models/auth import at host apply; Moshi `chief start omp` wiring to launcher.
- **NOT PORTABLE / EPHEMERAL**: pi-tasks extension state (`~/Work/.pi/tasks/tasks-<chiefSessionId>.json`) and rpiv-todo extension UI are not loadable in omp; drain/close active pi-tasks before swap, no automatic conversion (native omp todo is session-scoped; board rows dominate lasting state); Pi-only Omarchy UI extensions; live auth secrets not committed.
- **ROLLBACK**: stop/dismiss omp Chief, restore board backup/`restore-pi` snapshot, `pi --session <file>`; reverse host staging by restoring `~/.agents/AGENTS.md` backup, removing/restoring `~/.omp/profiles/chief/agent`, removing/restoring launcher, and restoring Moshi start/source/session via Moshi (Moshi manages `chief.json`).

### Files changed

- `bin/omp-project-status.mjs`, `src/pi-todo.js`: `--exclude-deleted` flag + filtering.
- `test/pi-todo.test.js`, `test/cli.test.js`: deleted-row lossless/filtered/CLI tests.
- `examples/pi-todo-session-deleted.example.jsonl`: synthetic pending+deleted fixture.
- `pilot/stage-chief-profile.mjs`, `pilot/omp-chief`, `pilot/AGENTS.omp-chief.overlay.md`: staging script, launcher wrapper, proposed overlay.
- `docs/chief-pilot.md`: portability matrix, host apply/rollback, profile/launcher, overlay pointer.
- `docs/rollout.md`, `README.md`: migration/rollback command updates and pilot links.
- `.agents/skills/verify-omp-project-status/SKILL.md`, `features/README.md`, `features/migration-cli.md`, `features/chief-pilot.md`, `scripts/verify.sh`, `scripts/checks.mjs`: pilot + deleted-row verification coverage.
- `verification/artifacts/20261220-omp-chief-pilot-prep/`: this report, `decisions.tsv`, `pr-body.md`, verify logs/summary, visual proof PNG + index.

### Evidence pointers

- `verification/artifacts/20261220-omp-chief-pilot-prep/verify/assertions.log` — all 92 assertions.
- `verification/artifacts/20261220-omp-chief-pilot-prep/verify/steps.tsv` — command/exit log.
- `verification/artifacts/20261220-omp-chief-pilot-prep/verify/unit-tests.log` — Node test output.
- `verification/artifacts/20261220-omp-chief-pilot-prep/verify/migration-deleted-*.log` — deleted-row migration CLI evidence.
- `verification/artifacts/20261220-omp-chief-pilot-prep/verify/pilot-*.log` — staging/refusal/backup/idempotence/launcher/profile extension evidence.
- `verification/artifacts/20261220-omp-chief-pilot-prep/verify/summary.txt` — assembled terminal summary.
- `verification/artifacts/20261220-omp-chief-pilot-prep/visual-proof/verify-drive.png` — rendered terminal proof (641 KB, captured 2026-12-20T14:10:47Z).
- `verification/artifacts/20261220-omp-chief-pilot-prep/visual-proof/index.md` — capture command, timestamp, limits.

## Decisions

See `decisions.tsv` for timestamped rows. Key choices:

- Named flag `--exclude-deleted`, default lossless export, ids/`nextId` preserved.
- Rollback uses `pi --session`, not `--resume`.
- Staging requires explicit target and writes only config; no live HOME default.
- Launcher pins `/usr/sbin/omp --profile chief` with `NONO_NO_PROXY=1`; workers keep `/usr/local/bin/omp`.
- Compaction uses explicit `thresholdTokens: 225000` and `keepRecentTokens: 20000`; omitted Pi `reserveTokens` trap.
- MCP `goalie`, provider models/auth, extension copies, and AGENTS overlay are host-apply steps, not committed.

## NOT VERIFIED until host apply

- Real host `~/.omp` writes or running `pilot/stage-chief-profile.mjs --target-home` against the owner HOME; real `/usr/sbin/omp` unsandboxed launch through `pilot/omp-chief`; Moshi `chief start omp` wiring/launcher PATH.
- Live provider model/auth configuration in the `chief` profile; merging Pi MCP `goalie` into the chief profile without printing secrets/personal IDs; copying/symlinking host Moshi/herdr/credgate/chief-handoff extensions from the default omp profile.
- Applying the proposed `~/.agents/AGENTS.md` overlay to the live shared file; dual-harness `chief-handoff` adapter implementation (separate work unit).
- Real host Pi session export against live `~/.pi` and live Pi `--session` resume; only synthetic fixtures were exercised here.
- Real host board backup/restore and stop/start Chief semantics.
- Interactive TUI rendering; visual proof is headless print/RPC/CLI output rendered to a terminal-style PNG.
- Remote push, PR creation, GitHub CI, and fresh independent verifier pass; `pr-body.md` leaves the Independent verifier section pending until the Chief assigns a fresh verifier.

## Commit gates

- `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` — executed after committing; result recorded in final gate run.
- `git diff --check` — PASS before commit.
- `bash <owner-home>/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh .` — readiness check for repo gates; see final gate run output.
