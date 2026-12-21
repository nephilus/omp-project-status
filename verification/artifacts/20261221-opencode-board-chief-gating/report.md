# OpenCode board plugin Chief-session gating fix report

Run ID: `20261221-opencode-board-chief-gating`
Date: 2026-12-21
Branch: `fix/opencode-board-chief-gating` from `origin/main` (`4799af2`)

## Goal and finish condition

Only the live Chief session recorded in `$MOSHI_STATE_DIR/chief.json` (or
`~/.local/state/moshi/chief.json`) may use the OpenCode `project_status` tool
and `/project-status` command. Missing or mismatched `chief.json` stays a silent
no-op, and `chief.json` stays read-only. Fix the real gating leak found by the
live OpenCode readiness shadow trial where the non-Chief shadow session
`ses_d694fc52cffesvImA5F7sV5KnX` called `project_status list` and read all 11
board rows. Deliver unit regressions, fake-host OpenCode drive/check coverage,
docs, committed evidence, report, visual proof, and PR body draft on local
commits only.

## Root cause

`readChiefSessionIds` in `opencode/plugin.js` collected the explicit live
`chief.sessionId` fields and then recursively walked the entire `chief.json`
value tree, adding every string under any key matching `/session/i`. In the
real `chief.json` shape, `chief.sessionId` is the Pi Chief session
`01a29492-e8f0-71d3-b2b8-af8125800b26`, while `ended[]` holds many
builder/verifier session ids including the shadow session, and `nextTask` and
task records hold further session ids. Those historical and worker ids were
authorized, so the non-Chief shadow session passed gating and read the board.

## Fix

`opencode/plugin.js` now reads only explicit live Chief fields:

- nested `chief.{sessionId,sessionID,session_id,session}` (including real
  `chief.sessionId`)
- explicit top-level fallbacks
  `{chiefSessionId,chiefSessionID,sessionId,sessionID,session_id,session}`

The recursive session-key scan is removed. Session ids under `ended[]`,
`nextTask`, and arbitrary task records never authorize a session. Missing,
malformed, or mismatched `chief.json` remains a silent no-op for tool and
command, and `chief.json` is only read, never written. Existing supported
top-level and nested `chief` shapes continue to work.

## Tests and drive coverage

- Added `examples/chief-state-regression.example.json`: real-shaped fixture with
  live `chief.sessionId`, `ended[]` containing the shadow session
  `ses_d694fc52cffesvImA5F7sV5KnX` plus builder/verifier sessions, and
  `nextTask`/task-record session data.
- Added unit regression in `test/opencode-plugin.test.js`: asserts
  `readChiefSessionIds` returns only the live Chief id and that non-Chief list,
  upsert, delete, and command calls are silent no-ops with no board write and
  unchanged `chief.json`; live Chief remains allowed.
- Extended `scripts/verify.sh drive opencode` and `scripts/checks.mjs opencode`
  with real-shaped fixture calls for shadow list/upsert/delete/command,
  nextTask list denial, live Chief control, seeded board byte equality, and
  `chief.json` read-only comparison. Updated `features/opencode-board.md`,
  `SKILL.md`, `README.md`, and `docs/chief-pilot.md`.

## Before/after evidence

Before fix, on base `4799af2` code with the new fixture and regressions already
added:

- `npm test` (captured in `verify/before-fix-unit-tests.log`): 31 tests, 30
  passed, 1 failed. `readChiefSessionIds` returned the live Chief id plus the
  shadow id `ses_d694fc52cffesvImA5F7sV5KnX`, builder/verifier ended ids,
  `nextTask` ids, and task-record ids (10 ids instead of the expected 1).
- `verify.sh drive opencode` (captured in
  `verify/before-fix-opencode-assertions.log`): 53 passed, 7 failed; all new
  real-shaped gating assertions failed, including shadow list/upsert/delete/
  command and nextTask denial, plus board immutability and live-Chief control
  because the leaked shadow calls had already mutated the seeded board.

After fix:

- `npm test`: 31 tests, 31 passed, 0 failed.
- `verify.sh all`: exit 0, 157 assertions passed, 0 failed, 51 steps; scratch
  cleaned. Large pieces: doctor 32, unit-tests step 1, tool 15, command 4,
  migration 24, pilot 17, opencode 60, visual 4.
- New OpenCode assertions passed: `opencode.gating.real-fixture`,
  `real-ended-list`, `real-ended-upsert`, `real-ended-delete`,
  `real-ended-command`, `real-nexttask`, `real-ended.no-write`,
  `real-chief`. Shadow list/upsert/delete/command and nextTask list returned
  empty no-ops; the seeded board stayed byte-identical; `chief.json` stayed
  unchanged; live `chief.sessionId` still listed the two-row board.

## Commands and results

| Command | Result |
| --- | --- |
| `npm test` (before fix, new regression added) | FAIL — 31 tests, 30 passed, 1 failed (shadow/ended/nextTask ids leaked) |
| `node --test test/opencode-plugin.test.js` via `npm test` (after fix) | PASS — 31 tests, 31 passed, 0 failed |
| `env VERIFY_RUN_ID=20261221-opencode-board-chief-gating bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` (before fix, `drive opencode` only) | FAIL — opencode 53 passed, 7 failed on new real-shaped gating assertions |
| `env VERIFY_RUN_ID=20261221-opencode-board-chief-gating bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` (after fix) | PASS — exit 0, 157 assertions passed, 0 failed, 51 steps, scratch cleaned |
| `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` | PASS — `evidence OK` after final commit |
| `bash ~/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh . --ship` | PASS — `READY (ship mode)` after final commit and clean worktree |
| `git diff --check` | PASS — no whitespace errors |

## Full verify output summary

`verify/summary.txt` (480 lines) contains the doctor output, all 51 steps with
exit codes and commands, unit test tail, all 157 assertions, real omp extension
tool drives, canonical board JSON, RPC `/project-status` output, migration CLI
including `--exclude-deleted`, installed OpenCode fake-host drive, command
notify, missing/mismatched gating, the new real-shaped `ended[]`/`nextTask`
gating regression logs, real OpenCode isolated runtime sandbox bind denial,
pilot staging/launcher/real profile extension discovery, and staged Chief
profile config. Counts: doctor 32 PASS, unit-tests step 1 PASS, tool 15 PASS,
command 4 PASS, migration 24 PASS, pilot 17 PASS, opencode 60 PASS, visual 4
PASS, 0 FAIL. Exact commands and step exit codes are in `verify/steps.tsv` and
`verify/assertions.log`.

## Visual proof

- `visual-proof/verify-drive.png` — rendered terminal proof from
  `verify/summary.txt` via `~/.agents/pstack/enforce/capture-proof terminal`,
  captured 2026-12-21T03:45:41Z, 1,335,899 bytes, valid PNG magic
  `89504e470d0a1a0a`, exit 0. It includes the real-shaped OpenCode gating
  regression logs and live-Chief allowed output.
- `visual-proof/index.md` — capture command, timestamp, source logs, and
  limits (headless/fake-host output with max 500 wrapped lines, not an
  interactive TUI screenshot).

## Verified vs NOT VERIFIED

Verified: unit regression (`31/31`), full isolated verify run (`157/157`
assertions, 51 steps, exit 0), installed OpenCode plugin fake-host gating
regression with real-shaped fixture, seeded board/chief.json read-only checks,
live Chief allowed, and all pre-existing omp/RPC/migration/pilot/OpenCode paths
still green.

NOT VERIFIED:

- Live OpenCode server runtime plugin loading remains NOT VERIFIED here: the
  isolated `opencode run` attempt is blocked by the sandbox localhost bind
  denial (`permission denied 127.0.0.1:0`), recorded in
  `verify/opencode-real-runtime.log` and
  `verify/opencode-real-runtime-server.log`.
- Live host apply into `~/.config/opencode` and the live OpenCode shadow rerun
  were deliberately not performed; Chief will reinstall and rerun the shadow
  after merge. Live `~/.config/opencode`, live board, `~/.pi`, `~/.moshi`, and
  `~/.config/pi` were not touched or inspected.
- Fresh independent verifier pass is NOT VERIFIED here; a separate fresh
  verifier will verify and add `verifier-report.md`. This report is the builder
  report only.
- Cross-model review of `decisions.tsv` was not run: this harness has no
  subagent tool, and spawning another harness could touch forbidden live
  `~/.pi` state.
- Remote push, PR creation, merge, and GitHub CI were not performed per scope.

## Decisions

See `decisions.tsv` for the timestamped decision trail.

## Commit gates

- `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict`
  — PASS, `evidence OK`, exit 0 on final `origin/main..HEAD`.
- `bash ~/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh . --ship`
  — PASS, `READY (ship mode)`, exit 0 on final branch with clean tracked
  worktree.
