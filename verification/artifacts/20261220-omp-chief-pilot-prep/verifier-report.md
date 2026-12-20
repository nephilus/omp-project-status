# Independent verifier report - omp Chief pilot prep/rollback package

Run ID: `20261220-omp-chief-pilot-prep`
Date: 2026-12-20
Branch: `feat/chief-pilot-prep` (local only; no push, no PR)
Builder commit: `f136fb256cbae3b454bb99c92fb471356f812aa5` (`f136fb2`)
Parent: `origin/main` `351dd65a45d6143a78b34fbeac9cbd67f21059a4`
Verifier: fresh independent verifier agent; did not author `f136fb2` or its artifacts. Edited/committed only this report.

## Finish condition

Independent PASS/FAIL verdict on whether the local branch commit has the portability/rollback matrix, `--exclude-deleted` export option, accurate `pi --session` rollback docs, safe temp-HOME Chief profile/launcher staging package, real tests/verify/evidence and visual proof, no live host changes, and a PR body draft ready for the Chief to fill the verifier verdict. Report ends with verdict and checklist counts.

## Overall result

**FAIL** - one blocker in the committed PR body draft: its two environment-prefixed `command:` lines fail the repo's own `enforce/evidence-check.mjs pr` gate even after the verifier verdict is filled. All implementation, docs, staging, tests, verify evidence, visual proof, commit evidence, and host-safety checks pass independently.

## Checklist

Checklist counts: **12 PASS, 1 FAIL**.

| Check | Result | Findings |
| --- | --- | --- |
| Diff scope, whitespace, secrets/redaction, no live writes | PASS | `git diff origin/main...HEAD` matches the claimed 56 files; `git diff --check` clean. No secrets, tokens, emails, personal IDs, MCP host values, or real `/home/` paths in the diff or committed artifacts (owner home is `<owner-home>`, scratch is `/var/tmp/...`). Scripts/tests use explicit temp HOME/scratch; no live `~/.pi`, `~/.omp`, `~/.moshi`, `~/.agents/AGENTS.md`, `/usr/local/bin/omp`, or host config writes were found. Working tree clean before this report. |
| `export-pi --exclude-deleted` behavior | PASS | Default export lossless: deleted fixture gives 4 rows ids `[1,2,11,12]` statuses `[pending,pending,deleted,deleted]`, `nextId=18`. `--exclude-deleted` gives 2 rows ids `[1,2]`, `nextId=18`, `show` lists only live rows, `restore-pi` emits 2 tasks with `nextId=18`, re-export after restore equals the filtered board ignoring row `updatedAt`; modes `700`/`600`. Malformed value `--exclude-deleted=yes` exits 2; missing `--session` exits 2. Unit tests cover only-deleted snapshots (`rows=[]`, `nextId` preserved). |
| Tests | PASS | Fresh `TMPDIR=/var/tmp npm test`: 20 tests, 20 passed, 0 failed. New tests assert appended CLI/board behavior, not source text. Committed `verify/unit-tests.log` matches 20/20. |
| Rollback docs (`pi --session`) | PASS | Installed Pi 1.10.0 help confirms `--session <path|id>` opens a session and `--resume, -r` picks a session; `docs/rollout.md` and `docs/chief-pilot.md` now use `pi --session <file>` and correctly distinguish `--resume` as the picker. Raw Pi session backup, lossless export plus filtered board, board pre-rollback backup, `restore-pi --cwd`, and host reversal steps (AGENTS backup, chief profile dir, launcher, Moshi start/source/session) are clear, honest, and reversible. Live Pi resume is explicitly NOT VERIFIED. |
| Staging script safety and behavior | PASS | `pilot/stage-chief-profile.mjs` requires exactly one of `--target-home`/`--profile-dir`; no target exits 2 without touching HOME; `--target-home /` and `--profile-dir /` exit 1; both flags and invalid profile names exit 2; symlink/non-directory profile target refused without writing. Stages only `config.yml` (0600) in a 0700 agent dir via `wx` temp + fsync + atomic rename; differing existing config is backed up to `config.yml.bak-<UTC>` (0600, verified drift content) before replacement; identical re-run prints `unchanged` and creates no second backup; `--profile-dir` works. |
| Staged config minimal/safe | PASS | Staged config has `modelRoles.default: litellm/deepseek-flash:high`, compaction `enabled: true`, `thresholdTokens: 225000`, `keepRecentTokens: 20000`, `autoContinue: false`, `asyncEnabled: false`, `idleEnabled: false`, `midTurnEnabled: true`, memory `backend: off`; no `reserveTokens`, MCP, models, auth, or worker extras (`agent` dir contains only `config.yml`). Real omp `--profile chief` loaded the staged profile in temp HOME without config errors. |
| Launcher wrapper | PASS | `pilot/omp-chief` (0755) exports `NONO_NO_PROXY=1` and execs `${OMP_CHIEF_OMP_BIN:-/usr/sbin/omp} --profile ${OMP_CHIEF_PROFILE:-chief} "$@"`. Fake-binary runs confirm argv `--profile chief --version` / `--profile chief -p hi` and `NONO_NO_PROXY=1`. Does not touch or replace worker `/usr/local/bin/omp`; docs say Chief-only PATH entry. Real `/usr/sbin/omp` launch is honestly NOT VERIFIED. |
| Portability matrix completeness | PASS | `docs/chief-pilot.md` covers SEAMLESS, NEEDS ADAPTER / STAGING, NOT PORTABLE / EPHEMERAL, Exact rollback, and NOT VERIFIED until host apply. The overlay proposal (`pilot/AGENTS.omp-chief.overlay.md`) is proposal-only, keeps Pi rules intact, maps omp to native `todo`/`project_status`, and stays unapplied. |
| Verification skill and committed evidence | PASS | `verify.sh all` with isolated run id `20261220-omp-chief-pilot-prep-verifier` and `TMPDIR=/var/tmp`: **92 passed, 0 failed** (doctor 27, unit-tests step 1, tool 15, command 4, migration 24, pilot 17, visual 4), exit 0; scratch cleaned. Matches committed `verify/assertions.log` (92 PASS / 0 FAIL) and builder report counts. Steps/logs show real omp print/RPC execution, real omp `--profile chief` extension auto-discovery and `project_status` tool call, real CLI outputs, real staging/backup/idempotence/launcher evidence. Verifier-generated run artifact dir was inspected and removed, leaving the working tree clean. |
| Visual proof | PASS | `visual-proof/verify-drive.png` is a real PNG (`89504e470d0a1a0a`, 1216 x 5659, 8-bit RGB, 655441 bytes), not a placeholder; `capture-proof.log` and `verify/summary.txt` (15228 bytes, real logs incl. `--exclude-deleted`, staging, launcher, profile discovery) match; `visual-proof/index.md` records capture command/timestamp/limits. |
| Report, decisions, links accuracy | PASS | Builder `report.md`, `decisions.tsv`, and `pr-body.md` files/evidence paths exist; claimed test/assertion/visual numbers match actual artifacts; NOT VERIFIED list honestly covers live host apply, real model/auth/MCP, Moshi wiring, real Pi export/resume, interactive TUI, push/PR/CI. No overclaims found. |
| Repo gates (commit + readiness) | PASS | `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` -> `evidence OK` (before and after this report commit). `check-repo-ready.sh . --ship` -> `READY: . (ship mode)`, exit 0. `git diff --check` clean. |
| PR body draft gate readiness | FAIL | Content is accurate and all required sections are present, but `node enforce/evidence-check.mjs pr --repo . --body verification/artifacts/20261220-omp-chief-pilot-prep/pr-body.md` fails even after filling the verifier verdict: `FAIL: path does not exist in the working tree: TMPDIR=/var/tmp` and `FAIL: command not found on PATH: VERIFY_RUN_ID=20261220-omp-chief-pilot-prep`. The checker resolves the first token of each `command:` item, so leading `ENV=value` prefixes break it; CI runs this gate on PR bodies. See Required fix. |

## Required fix

1. In `verification/artifacts/20261220-omp-chief-pilot-prep/pr-body.md` `## Verification`, start both env-prefixed commands with a resolvable executable, e.g. `- command: \`env TMPDIR=/var/tmp npm test\` ...` and `- command: \`env VERIFY_RUN_ID=20261220-omp-chief-pilot-prep TMPDIR=/var/tmp bash .agents/skills/verify-omp-project-status/scripts/verify.sh all\` ...` (or drop the env prefixes). Verified locally: with the verdict filled and `env ` added to those two lines, `node enforce/evidence-check.mjs pr --repo . --body <copy>` returns `evidence OK`, exit 0.
2. After the fix, fill `## Independent verifier` with the fresh verifier identity and pass verdict and rerun `evidence-check pr` before push. This verifier did not edit `pr-body.md` per the report-only constraint.

## Commands run by this verifier

- `git diff --stat/--name-status/--check origin/main...HEAD`, sensitive-string and personal-path scans of diff and committed artifacts, `git show -s` on `f136fb2`.
- `TMPDIR=/var/tmp npm test` -> 20 passed, 0 failed, exit 0.
- Targeted scratch CLI roundtrip under `/var/tmp` (lossless export, `--exclude-deleted` export, `show`, `restore-pi`, filtered re-export, modes, bad-flag and missing-arg exit 2) -> all PASS.
- Targeted staging scratch checks under `/var/tmp` (no target/root/profile-dir-root/both-flags/bad-profile/symlink/non-dir refusals, untouched HOME, stage modes/content, drift backup, idempotence, direct profile-dir, launcher fake binary argv/env) -> all PASS.
- `VERIFY_RUN_ID=20261220-omp-chief-pilot-prep-verifier TMPDIR=/var/tmp bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` -> 92 passed, 0 failed, exit 0; scratch and verifier artifact dir cleaned.
- `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` -> `evidence OK`, exit 0 (run before and after this report commit; both passed).
- `node enforce/evidence-check.mjs pr --repo . --body verification/artifacts/20261220-omp-chief-pilot-prep/pr-body.md` -> exit 1 (pending verifier plus the two command-prefix failures). Simulated filled verdict -> only the two command-prefix failures; filled verdict + `env ` prefixes -> `evidence OK` (exit 0).
- `bash <owner-home>/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh . --ship` -> `READY: . (ship mode)`, exit 0.
- `pi --help` against live HOME was denied by the sandbox on `~/.pi/agent/trust.json.lock` (expected; no workaround to live state). With an isolated temp HOME, Pi 1.10.0 help confirmed `--session <path|id>` and `--resume, -r`.
- Inspected `pilot/*`, `docs/chief-pilot.md`, `docs/rollout.md`, `src/pi-todo.js`, `bin/omp-project-status.mjs`, tests, `verify.sh`, `checks.mjs`, feature docs, report/decisions/pr-body, all committed verify logs, visual index/PNG properties, `enforce/evidence-check.mjs`, workflow, and PR template.

## Non-blocking observations

- `verify.sh` writes artifacts under `verification/artifacts/<run-id>/` by design; this verifier used a distinct run id and removed that generated directory so only this report changes.
- `verify/summary.txt` records `88 passed` because it is written before the final 4 visual-proof assertions append to `assertions.log`; the committed `assertions.log` has the full 92 and the builder report cites 92 correctly.
- Live host apply, real provider/auth, MCP goalie merge, Moshi wiring, real `/usr/sbin/omp` launch, real Pi `~/.pi` export/resume, interactive TUI, and push/PR/CI remain NOT VERIFIED and are honestly listed.

## Blocker

`pr-body.md` `Verification` command items fail `enforce/evidence-check.mjs pr` due to leading env-assignment prefixes; CI would fail on a PR body copied from this draft. Fix command lines (prefix `env ` or remove env assignments), fill verifier verdict, and rerun `evidence-check pr`.

VERDICT: FAIL
