# fix(opencode): restrict Chief board gating to live Chief session fields

## Finish condition

Only the live Chief session recorded in `chief.json` can use the OpenCode `project_status` tool and `/project-status` command; non-Chief sessions whose ids appear in `ended[]`, `nextTask`, or task records are silent no-ops; `chief.json` stays read-only; unit, fake-host drive, docs, report, and visual proof are committed on local commits only.

## Why

The OpenCode board plugin's `readChiefSessionIds` recursively collected every value under any key matching `/session/i`. In real `chief.json`, `ended[]` contains historical builder/verifier session ids including the live shadow session `ses_d694fc52cffesvImA5F7sV5KnX`, so a non-Chief OpenCode session passed gating and read all 11 board rows.

## What changed

`opencode/plugin.js` now reads only explicit live Chief fields (`chief.sessionId` and supported nested/top-level aliases), never ids under `ended[]`, `nextTask`, or arbitrary task records. Added `examples/chief-state-regression.example.json`, a unit regression in `test/opencode-plugin.test.js`, real-shaped gating cases in `scripts/verify.sh drive opencode` and `scripts/checks.mjs opencode`, and updated README, `docs/chief-pilot.md`, feature docs, and SKILL.md.

## Scope

No live `~/.config/opencode`, live board, `~/.pi`, `~/.moshi`, host configs, timers, or other repos touched; no push, PR, merge, or main changes; no verifier report written.

## Tradeoffs

Kept existing safe top-level fallback and nested `chief` shapes rather than narrowing only to `chief.sessionId`, so current supported `chief.json` producers keep working while the recursive scan is deleted. Added a committed real-shaped fixture so the regression is reproducible in unit and fake-host drives without reading live state.

## Blast Radius

Gating only changes authorization for session ids found outside explicit live Chief fields; matching, missing, malformed, and mismatched behavior stays the same. Existing omp extension, RPC command, migration CLI, pilot profile discovery, and OpenCode tool/command/install/uninstall tests all re-ran green.

## Verification

- artifact: `verification/artifacts/20261221-opencode-board-chief-gating/report.md` — builder report with root cause, before/after evidence, commands, counts, and NOT VERIFIED limits
- artifact: `verification/artifacts/20261221-opencode-board-chief-gating/verify/assertions.log` — 157 PASS, 0 FAIL assertions including 60 OpenCode assertions
- artifact: `verification/artifacts/20261221-opencode-board-chief-gating/verify/before-fix-unit-tests.log` — before fix 30 passed, 1 failed showing shadow/ended/nextTask id leak
- artifact: `verification/artifacts/20261221-opencode-board-chief-gating/verify/before-fix-opencode-assertions.log` — before fix 53 passed, 7 failed on new real-shaped gating checks
- artifact: `verification/artifacts/20261221-opencode-board-chief-gating/verify/unit-tests.log` — 31 tests, 31 passed, 0 failed
- command: `npm test` — 31 tests, 31 passed, 0 failed
- command: `env VERIFY_RUN_ID=20261221-opencode-board-chief-gating bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` — exit 0, 157 assertions passed, 0 failed, 51 steps, scratch cleaned
- command: `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` — `evidence OK`
- command: `bash .agents/skills/chief-dispatch/scripts/check-repo-ready.sh . --ship` — `READY (ship mode)` (owner-local helper; see report for exact owner path run)

## Visual proof

- visual: `verification/artifacts/20261221-opencode-board-chief-gating/visual-proof/verify-drive.png` — rendered terminal proof of real verification outputs including real-shaped ended/nextTask gating and live-Chief allowed output; captured 2026-12-21T03:45:41Z with `capture-proof terminal` from `verify/summary.txt`; limits: headless/fake-host output, max 500 wrapped lines, not an interactive TUI screenshot; live OpenCode server loading is NOT VERIFIED due sandbox localhost bind denial

## Independent verifier

- agent/session: pending fresh independent verifier (builder did not write `verifier-report.md`)
- verdict: pending

## Deferrals

Live OpenCode server runtime plugin loading and host apply remain NOT VERIFIED due sandbox localhost bind denial (`permission denied 127.0.0.1:0`) and scope; Chief will reinstall and rerun the live shadow after merge. Fresh independent verifier pass is pending. Task-store bridge remains a separate later work unit.

## Layer

Layer 1 repo plugin/test/verification-skill code and docs, plus layer 2 mechanical verification/evidence gates.
