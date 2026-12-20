# feat(omp-project-status): prepare omp Chief pilot swap and rollback package

## Finish condition

A local commit on `feat/chief-pilot-prep` with complete evidence under `verification/artifacts/20261220-omp-chief-pilot-prep/` and a portability/rollback matrix for swapping Chief from Pi to an omp pilot and back, without live host changes.

## Why

Preparing the omp Chief pilot needs a board export without Pi tombstones, confirmed rollback instructions (`pi --session`), a safe temp-HOME staging package for the `chief` omp profile and unsandboxed launcher, and an explicit matrix of what ports seamlessly, what needs staging, and what is not portable.

## What changed

Added `export-pi --exclude-deleted` with synthetic deleted-row fixture/tests; updated `docs/rollout.md` and README rollback guidance; added `docs/chief-pilot.md`, executable `pilot/stage-chief-profile.mjs`, `pilot/omp-chief`, and `pilot/AGENTS.omp-chief.overlay.md`; extended the verification skill/doctor/checks with deleted-row and pilot features.

## Scope

Does not write live `~/.omp`, `~/.pi`, `~/.moshi`, `~/.agents/AGENTS.md`, or host config; does not push, create a PR, run host apply, inspect Pi/Moshi state, or include secrets/MCP personal IDs. Live host apply and permanent verification remain owner/Chief steps after fresh verifier approval.

## Tradeoffs

- Default export stays lossless; `--exclude-deleted` is explicit so raw backups and rollback snapshots keep tombstones while the omp board hides them.
- Staging writes only `config.yml`; extensions, MCP `goalie`, provider auth, and AGENTS overlay stay explicit host-apply steps rather than scripted secret handling.

## Blast Radius

CLI filtering only affects `export-pi --exclude-deleted`; default export/restore behavior unchanged. Pilot scripts write only to an explicit target and refuse unsafe targets. Checked by unit tests, isolated temp-HOME staging/refusal/backup/idempotence runs, real omp `--profile chief` extension discovery, and the full isolated verify run.

## Verification

- artifact: `verification/artifacts/20261220-omp-chief-pilot-prep/report.md` — builder report, portability matrix summary, commands, and NOT VERIFIED limits
- artifact: `verification/artifacts/20261220-omp-chief-pilot-prep/verify/assertions.log` — 92 PASS, 0 FAIL assertions
- artifact: `verification/artifacts/20261220-omp-chief-pilot-prep/decisions.tsv` — timestamped decisions with evidence
- command: `env TMPDIR=/var/tmp npm test` — 20 tests, 20 passed, 0 failed
- command: `env VERIFY_RUN_ID=20261220-omp-chief-pilot-prep TMPDIR=/var/tmp bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` — 92 assertions passed, scratch cleaned
- command: `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` — PASS after local commit
- command: `git diff --check` — PASS

## Visual proof

- visual: `verification/artifacts/20261220-omp-chief-pilot-prep/visual-proof/verify-drive.png` — rendered terminal proof of real omp/RPC/migration/pilot/profile-discovery outputs; captured 2026-12-20T14:10:47Z with `capture-proof terminal` from `verify/summary.txt`; limits: headless output, not interactive TUI; host apply/Pi resume not run

## Independent verifier

- agent/session: fresh independent verifier r2 (`omp:01a293f0-cae2`, PI_SESSION_ID `01a293f0-cae2-70e8-9fae-def500356a93`; did not author `f136fb2`, `8da55aa`, or `8b1d094`) — see `verification/artifacts/20261220-omp-chief-pilot-prep/verifier-report-r2.md`
- verdict: pass — 13 PASS, 0 FAIL independent r2 checklist; see `verification/artifacts/20261220-omp-chief-pilot-prep/verifier-report-r2.md`

## Deferrals

Live host apply (real `~/.omp` writes, real `/usr/sbin/omp` launch, Moshi `chief start omp` wiring, provider auth/MCP `goalie` merge, host extension copies, AGENTS overlay), real Pi `~/.pi` export/resume, dual-harness `chief-handoff` adapter (separate unit), and remote push/PR/CI are deferred to Chief/owner host steps and documented as NOT VERIFIED.

## Layer

Layer 1 repo CLI/docs/staging package, plus layer 2 verification/evidence gates in `.agents/skills/verify-omp-project-status/`.
