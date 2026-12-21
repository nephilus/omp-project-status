# Standing board authoring guidance report

Run ID: `20261221-board-authoring-guidance`
Date: 2026-12-21
Branch: `feat/omp-only-split` from `origin/main` (`47e76b6`)

## Finish condition

The board authoring guidance doc and README section are committed for the omp-only repo (OpenCode-TUI-panel-specific guidance trimmed), with this report, the copied verify logs (82 PASS / 0 FAIL), and a committed real visual proof PNG + index under `verification/artifacts/20261221-board-authoring-guidance/visual-proof/`.

## Provenance

The previous agent's herdr worktree `~/.herdr/worktrees/omp-project-status/docs-board-authoring-guidance` was not readable from this worker sandbox (nono denied `~/.herdr`). The Chief copied the uncommitted doc and verification logs to `/var/tmp/board-guidance-copy/`; this work copies them into a fresh worktree/branch and commits them. The old herdr worktree is left untouched for the Chief.

## What changed

- Added `docs/board-authoring-guidance.md`, trimmed for the omp-only repo: board purpose, omp/Pi update paths, `project_status` fields/upsert semantics, subject contract, status conventions, worked examples, and how omp `/project-status` / CLI `show` render rows.
- Removed the OpenCode-TUI-panel-specific guidance (OpenCode Chief gating bullet, glyph/tone table, theme colors, panel layout/refresh sections) that no longer applies after the repo split.
- Added a `Board authoring guidance` section to `README.md` pointing at the doc.
- Added `verification/artifacts/20261221-board-authoring-guidance/visual-proof/verify-board-authoring.png` and `index.md`; captured from the real CLI `show` renderer on the doc's worked-example subjects.
- Kept the copied unmodified verification logs under `verification/artifacts/20261221-board-authoring-guidance/` (paths redacted to `<owner-home>`).

## Verification summary

- Copied verification logs: **82 PASS, 0 FAIL** (`verify/assertions.log`: doctor 38, unit-tests 1, tool 15, command 4, migration 24). Logs also include pilot drive outputs from the prior run.
- Fresh omp-only split verification run on this branch (after removing `opencode/`): **95 PASS, 0 FAIL** under `verification/artifacts/20261221-omp-only-split/`.
- `npm test` on this branch: 20 tests, 20 pass, 0 fail.
- Visual proof: `verification/artifacts/20261221-board-authoring-guidance/visual-proof/verify-board-authoring.png` (102855 bytes, 1216x1060, PNG).

## Evidence

- artifact: `verification/artifacts/20261221-board-authoring-guidance/report.md` — this report
- artifact: `verification/artifacts/20261221-board-authoring-guidance/verify/assertions.log` — 82 PASS / 0 FAIL copied logs
- artifact: `verification/artifacts/20261221-board-authoring-guidance/visual-proof/verify-board-authoring.png` — rendered CLI board output proof
- visual: `verification/artifacts/20261221-board-authoring-guidance/visual-proof/verify-board-authoring.png` — sample board subjects rendered by CLI `show`

## Limits

- The copied logs was produced from the previous herdr worktree before the repo split; they cover tool, command, migration, doctor, and unit tests. The fresh split verification run covers the current tree end to end.
- No live host board, `~/.pi`, `~/.omp`, `~/.config`, or OpenCode host state was read or modified.
- Visual proof is a rendered terminal image of synthetic CLI output, not an interactive TUI screenshot.
