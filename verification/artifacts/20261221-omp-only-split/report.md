# omp-only repo split report

Run ID: `20261221-omp-only-split`
Date: 2026-12-21
Branch: `feat/omp-only-split` from `origin/main` (`47e76b6`)

## Finish condition

`nephilus/omp-project-status` is omp-only: the OpenCode V2 server plugin, TUI panel, their installers/scripts/tests/feature docs, and OpenCode verify steps are removed; the omp extension, shared board libs, Pi migration CLI, Chief pilot, and remaining verification features are unchanged and pass.

## What changed

Removed from the repo (now owned by `nephilus/opencode-project-status`):

- `opencode/` (`plugin.js`, `install.mjs`, `install-tui.mjs`, `tui/plugin.js`, `tui/status.js`, `tui/runtime.js`).
- `test/opencode-*.test.js` (install, plugin, TUI install/plugin/status).
- `.agents/skills/verify-omp-project-status/features/opencode-board.md` and `opencode-project-status-tui.md`.
- `.agents/skills/verify-omp-project-status/scripts/opencode-drive.mjs` and `opencode-tui-drive.mjs`.
- `examples/chief-state-regression.example.json` (used only by the OpenCode gating drive).
- OpenCode features, steps, assertions, doctor file checks, and summary sections from `scripts/verify.sh`, `scripts/checks.mjs`, `SKILL.md`, and `features/README.md`.
- `opencode` from `package.json` `files`.
- OpenCode adapter/TUI sections from `README.md` and `docs/chief-pilot.md`, replaced with a pointer to `nephilus/opencode-project-status`.

Kept unchanged for omp/Pi behavior: `src/extension.js`, `src/board.js`, `src/board-actions.js`, `src/pi-todo.js`, `bin/omp-project-status.mjs`, `pilot/`, `examples/board.example.json`, `examples/pi-todo-session*.jsonl`, and the omp/Pi/CLI verification features (`tool`, `command`, `migration`, `pilot`, `visual-proof`).

## Test and verify summaries

- `npm test`: 20 tests, 20 pass, 0 fail.
- `VERIFY_RUN_ID=20261221-omp-only-split bash .agents/skills/verify-omp-project-status/scripts/verify.sh all`: exit 0, **95 passed, 0 failed**, scratch cleaned.
  - doctor + unit-tests step included; tool 15, command 4, migration 24, pilot 17, visual-proof 4.
- `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict`: PASS (`evidence OK`) after commit.
- `check-repo-ready.sh` ready and `--ship`: READY after commit.

## Evidence

- artifact: `verification/artifacts/20261221-omp-only-split/report.md` — this report
- artifact: `verification/artifacts/20261221-omp-only-split/verify/assertions.log` — 95 PASS / 0 FAIL
- artifact: `verification/artifacts/20261221-omp-only-split/verify/steps.tsv` — step/exit/command log
- visual: `verification/artifacts/20261221-omp-only-split/visual-proof/verify-drive.png` — rendered terminal proof of the verify summary
- command: `npm test` — 20 pass, 0 fail

## Limits

- OpenCode server plugin/TUI verification and live `~/.config/opencode` host state are out of scope for this repo; the live host files were not read or modified.
- No `~/.pi`, `~/.omp`, or `~/.moshi` live state was read or modified.
- Visual proof is rendered terminal output of the verification summary, not an interactive TUI screenshot.
- `pr-body-draft.md` at the original main clone root was left untouched and not committed.
