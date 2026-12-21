# Independent verifier report: OpenCode board Chief-session gating fix

Run ID: `20261221-opencode-board-chief-gating` (independent verifier pass)
Date: 2026-12-21
Branch: `fix/opencode-board-chief-gating`
Base: `origin/main` `4799af232d2e03d006782a63bd42acdbe1767573`
Verified builder HEAD: `06dbf2d7da95122e24e1edf63c2e0bc3d652ca51`
Builder commits verified: `ac015e63b1c250d9cc2aa659d4ea206d0d67c664`, `06dbf2d7da95122e24e1edf63c2e0bc3d652ca51`
Verifier identity: separate fresh verifier agent (not builder `pi:01a296b0-d842`)

## Goal and finish condition

Only the live Chief session recorded in `$MOSHI_STATE_DIR/chief.json` (or the
default `~/.local/state/moshi/chief.json`) may use the OpenCode
`project_status` tool and `/project-status` command. Missing, malformed, or
mismatched `chief.json` must be a silent no-op and `chief.json` stays read-only.
Session ids under `ended[]`, `nextTask`, or task records must not authorize an
OpenCode session. The finish condition requires the code fix, real-shaped
regression fixture and tests, fake-host OpenCode drive/checks, docs, committed
builder evidence and visual proof, clean branch gates, and this independent
verifier report with verdict.

## PASS/FAIL checklist against finish condition

- PASS: `opencode/plugin.js` `readChiefSessionIds` reads only explicit live
  Chief fields. Top-level fallbacks are
  `chiefSessionId`, `chiefSessionID`, `sessionId`, `sessionID`, `session_id`,
  `session`. Nested fields are
  `chief.{sessionId,sessionID,session_id,session}`. The recursive session-key
  scan is removed.
- PASS: `chief.json` is read with `existsSync` / `readFileSync` only. No write
  path exists in `opencode/plugin.js`; `chief.json` stayed byte-identical in
  unit, fake-host drive, and independent edge tests.
- PASS: Missing, malformed, array, scalar, and mismatched `chief.json` produce
  a silent no-op for both tool (`{ content: "" }`) and command (`""`, no
  notify), and do not create or mutate the board.
- PASS: Live Chief session remains allowed. Matching `chief.sessionId` and
  supported explicit aliases/top-level fallbacks authorize tool and command.
- PASS: `examples/chief-state-regression.example.json` contains live
  `chief.sessionId` `01a29492-e8f0-71d3-b2b8-af8125800b26`, the shadow session
  `ses_d694fc52cffesvImA5F7sV5KnX` in `ended[]`, additional ended builder and
  verifier ids, plus `nextTask` and `taskRecords` session ids.
- PASS: Unit regression in `test/opencode-plugin.test.js` asserts
  `readChiefSessionIds` returns only the live Chief id, and that non-Chief
  list, upsert, delete, and command calls are silent no-ops with board bytes
  and `chief.json` bytes unchanged; live Chief list remains allowed.
- PASS: Fake-host OpenCode drive and checks in `scripts/verify.sh` and
  `scripts/checks.mjs` exercise the installed plugin with the real-shaped
  fixture for shadow list/upsert/delete/command denial, `nextTask` list denial,
  live-Chief list control, seeded board byte equality, and `chief.json`
  read-only equality.
- PASS: Independent old-vs-new behavior check proves the old recursive code
  would leak all 10 fixture ids while the fixed code authorizes only the live
  Chief id. The leak is therefore caught by the new regression and drive.
- PASS: `npm test` passes independently with 31 tests, 31 passed, 0 failed.
- PASS: Independent full verification harness passes with verifier-specific run
  id: exit 0, 157 assertions passed, 0 failed, 51 steps, scratch cleaned.
- PASS: Builder committed logs, counts, summary, and visual proof claims match
  the committed artifacts inspected by this verifier.
- PASS: Commit range `origin/main..HEAD` has resolvable local `Evidence:` lines
  on every commit; strict evidence check exits 0 with `evidence OK`.
- PASS: `git diff --check` exits 0; `check-repo-ready.sh . --ship` exits 0 with
  `READY (ship mode)`.
- PASS: Live host state was not touched or inspected by this verifier; no
  forbidden paths were read, and no host mutation, push, PR, merge, sudo, nono
  profile change, or agent launch was performed.
- PASS: This report is the only file added by the verifier report commit, with
  resolvable `Evidence:` lines on that commit.

## Exact commands and independent results

| Command | Exit | Result |
| --- | --- | --- |
| `npm test` | 0 | 31 tests, 31 pass, 0 fail, 0 skipped |
| `env VERIFY_RUN_ID=20261221-opencode-board-chief-gating-verifier bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` | 0 | 157 assertions passed, 0 failed; 51 steps; scratch cleaned |
| `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` | 0 | `evidence OK` |
| `git diff --check` | 0 | no whitespace errors |
| `bash /home/donomarchym/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh . --ship` | 0 | `READY: . (ship mode)` |
| `git show origin/main:opencode/plugin.js` comparison run in temp copy | 0 | old code authorized 10 ids; fixed code authorized 1 live Chief id |
| Independent gating edge-case script in temp directory | 0 | missing/malformed/array/scalar/mismatch denied with no writes; nested chief and top-level fallbacks accepted; live Chief allowed |

Independent verifier harness breakdown: doctor 32 PASS, unit-tests step 1 PASS,
tool 15 PASS, command 4 PASS, migration 24 PASS, pilot 17 PASS, opencode 60
PASS, visual-proof 4 PASS, 0 FAIL, 51 steps. The verifier run used artifact
directory `verification/artifacts/20261221-opencode-board-chief-gating-verifier/`
and scratch `/tmp/verify-omp-project-status-20261221-opencode-board-chief-gating-verifier/`;
both were removed after recording results so only builder artifacts and this
report remain. New gating assertions passed:
`opencode.gating.missing`, `opencode.gating.mismatch`,
`opencode.gating.command`, `opencode.gating.real-fixture`,
`opencode.gating.real-ended-list`, `opencode.gating.real-ended-upsert`,
`opencode.gating.real-ended-delete`, `opencode.gating.real-ended-command`,
`opencode.gating.real-nexttask`, `opencode.gating.real-ended.no-write`,
`opencode.gating.real-chief`.

## Independent findings on gating behavior

- Diff inspection of `opencode/plugin.js` shows only the recursive `visit`
  walk removed. The remaining authoritative fields are the explicit top-level
  list and the explicit nested `chief` list. Comment states that session ids in
  `ended[]`, `nextTask`, and task records belong to past or worker sessions.
- Independent old-vs-new test in a temp copy loaded `origin/main:opencode/plugin.js`
  and current `opencode/plugin.js` against the committed real-shaped fixture.
  Old behavior returned 10 ids and allowed the live Chief, shadow session
  `ses_d694fc52cffesvImA5F7sV5KnX`, all ended ids, all `nextTask` aliases, and
  task-record ids. Fixed behavior returned only
  `["01a29492-e8f0-71d3-b2b8-af8125800b26"]`; every non-Chief id was denied.
- Independent edge-case script confirmed missing, malformed JSON, array,
  scalar, and mismatched `chief.json` all return `[]`, tool returns
  `{"content":""}`, command returns `""`, notify count is 0, board is not
  created or changed, and `chief.json` is unchanged.
- Nested `chief` fields (`sessionId`, `sessionID`, `session_id`, `session`) and
  explicit top-level fallbacks are accepted and trimmed/deduplicated. A
  `sessionId` inside `ended[]` is not read. Live Chief list and command both
  rendered the seeded board and notified as expected.
- No code path writes `chief.json`. The fake-host drive and independent script
  compare file bytes before and after denied and allowed calls.

## Builder artifact inspection

- `verification/artifacts/20261221-opencode-board-chief-gating/verify/assertions.log`:
  157 PASS, 0 FAIL.
- `verify/steps.tsv`: 51 step rows. Expected nonzero steps are
  `migration-no-snapshot` exit 1, `pilot-refuse-no-target` exit 2,
  `pilot-refuse-root` exit 1, and `opencode-real-runtime` exit 1 (sandbox
  localhost bind denial, recorded as NOT VERIFIED). All other steps exit 0.
- `verify/summary.txt`: 480 lines, includes the real-shaped gating regression
  section and live-Chief allowed output.
- `verify/before-fix-unit-tests.log`: 30 pass, 1 fail on the new regression
  with leaked ended/nextTask ids shown in the failure.
- `verify/before-fix-opencode-assertions.log`: 53 PASS, 7 FAIL, matching the
  seven new real-shaped gating assertions.
- `visual-proof/verify-drive.png`: valid PNG magic `89504e470d0a1a0a`, size
  1,335,899 bytes, IHDR 1216x10909, bit depth 8, color type 2. Matches builder
  report claim.
- `visual-proof/index.md`: documents capture command, capture timestamp
  `2026-12-21T03:45:41Z`, source summary, max 500 wrapped lines, and limits.
- `verify/opencode-gate-real-chief-list.log` shows the two-row board rendered
  for live `chief.sessionId`; `real-ended-list`, `real-ended-upsert`,
  `real-ended-delete`, `real-ended-command`, and `real-nexttask-list` logs show
  silent no-op output.

## Commit range and branch gates

- `git log origin/main..HEAD` has two commits before this report commit:
  `ac015e6 fix(opencode): gate board plugin on explicit live Chief session only`
  and `06dbf2d docs(verification): record OpenCode Chief gating fix evidence and visual proof`.
  Both carry resolvable local `Evidence:` lines.
- Strict evidence on verified builder range `origin/main..06dbf2d`: exit 0,
  `evidence OK`.
- `git diff --check`: exit 0.
- `check-repo-ready.sh . --ship`: exit 0, `READY (ship mode)`.
- After this report commit, strict evidence is rerun on `origin/main..HEAD`
  and the report commit diff is confirmed to change only
  `verification/artifacts/20261221-opencode-board-chief-gating/verifier-report.md`.

## Limits and NOT VERIFIED

- Live OpenCode server runtime plugin loading is NOT VERIFIED: the isolated
  `opencode run` attempt is blocked by sandbox localhost bind denial
  (`permission denied 127.0.0.1:0`), recorded in the builder's
  `opencode-real-runtime.log` and `opencode-real-runtime-server.log`.
- Live host apply into `~/.config/opencode` and the live OpenCode shadow rerun
  are NOT VERIFIED by design for this verifier. Chief handles them after merge.
- Real Home/Chief/Moshi state and interactive TUI behavior were not inspected
  or driven. This verifier did not read `~/.pi`, `~/.moshi`, `~/.config/pi`, or
  `~/.config/opencode`, and did not run `/home/donomarchym/.herdr` or launch an
  agent.
- No push, PR creation, or merge was performed.
- The verifier run-id artifact directory and `/tmp` scratch were deleted after
  recording counts and key outputs in this report.

VERDICT PASS
