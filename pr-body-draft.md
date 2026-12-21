# fix(opencode): wrap TUI project status rows and space project blocks

## Finish condition

The read-only OpenCode `opencode-project-status` TUI panel word-wraps each ongoing project subject to the panel content width with no lost content or ellipsis truncation, separates heading and project blocks with single blank lines, reacts to width changes, keeps all existing plugin/slot/toggle/refresh/install behavior, and ships unit tests, fake-host drive/checks, docs, report, visual proof, and local commit evidence.

## Why

The live right-pane panel showed each project as one tightly stacked, ellipsis-truncated line (for example `Portstamp: idle; main 34c42bc; PR #16 merged; verifier PASS;…`), which cut off status details and made adjacent projects hard to distinguish. Operators need readable wrapped project blocks with clear spacing.

## What changed

- `opencode/tui/status.js`: added `wrapLine` word wrapping (collapsing newlines/tabs/whitespace, splitting only unbreakable tokens wider than the pane, minimum sane content width 4 columns, no trailing spaces/content loss); `statusLines` wraps rows and messages, inserts one blank line between project blocks, and preserves board order and deleted/archived filtering.
- `opencode/tui/plugin.js`: renders `Project status`, one blank line, then wrapped project blocks; heading stays single-line/truncated and width changes re-wrap reactively.
- `test/opencode-tui-{status,plugin}.test.js`: added wrap, long-token fallback, narrow-width, newline collapse, no-trailing-space, block spacing, width reactivity/re-expand, content-loss, empty/malformed, order/filter, and refresh coverage.
- `.agents/skills/verify-omp-project-status/scripts/{opencode-tui-drive.mjs,checks.mjs,verify.sh}`: fake TUI host drive now renders wrapped blocks with blank separators, verifies narrow re-wrap and wide re-expand, and logs readable panel render blocks for visual proof.
- Updated `README.md`, verification `SKILL.md`, `features/README.md`, and `features/opencode-project-status-tui.md`; added artifact report, evidence, and visual proof.

## Scope

Only this worktree and its verification artifacts changed. No live `~/.config/opencode`, live board/chief state, `~/.pi`, `~/.moshi`, host config, timers, or other repos were touched; no push, PR, or merge. Server plugin `omp-project-status`, `project_status` tool, `/project-status` command, Chief gating, and decoupled `install-tui.mjs` path are unchanged.

## Tradeoffs

- Rows wrap rather than truncate so all words survive, at the cost of more vertical lines in very narrow panes; heading stays one line with `…` at narrow widths because it only names the panel.
- Content width is clamped to a 4-column minimum so ultra-narrow widths terminate predictably and stay readable without infinite loops; normal 42-column pane content width remains 40.
- `truncateLine` remains for the heading and existing helper API/tests; row/message rendering uses `wrapLine`.

## Blast Radius

Changes are confined to the TUI status renderer, panel slot composition, TUI unit tests, fake-host drive/checks, and docs. Existing omp tool/RPC, migration CLI, pilot, OpenCode server plugin/gating, TUI install/uninstall, watcher/session refresh, and all prior unit tests re-ran green in the full verification run. No runtime dependency, write path, or live host file is touched.

## Verification

- artifact: `verification/artifacts/20261221-opencode-project-status-wrap-spacing/report.md` — builder report with wrapped example, commands, counts, decisions, and NOT VERIFIED limits
- artifact: `verification/artifacts/20261221-opencode-project-status-wrap-spacing/verify/assertions.log` — full verify assertions, 0 failed
- artifact: `verification/artifacts/20261221-opencode-project-status-wrap-spacing/verify/opencode-tui-drive.log` — installed fake TUI host drive with wrapped/blank-line panel render and `DRIVE_OK`
- command: `npm test` — 44 tests, 44 passed, 0 failed
- command: `env VERIFY_RUN_ID=20261221-opencode-project-status-wrap-spacing bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` — exit 0, all assertions passed, scratch cleaned
- command: `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` — `evidence OK`
- command: `bash ~/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh . --ship` — `READY (ship mode)`

## Visual proof

- visual: `verification/artifacts/20261221-opencode-project-status-wrap-spacing/visual-proof/verify-drive.png` — rendered terminal proof including the wrapped multi-line project blocks with blank lines between projects from the installed fake-host drive; limits: headless/fake-host output, not a live OpenCode TUI screenshot (live TUI capture is NOT VERIFIED in this sandbox and is an owner/Chief post-install step)

## Independent verifier

- agent/session: pending fresh independent verifier (builder did not write `verifier-report.md`)
- verdict: pending

## Deferrals

Live OpenCode TUI runtime rendering/screenshot and live `~/.config/opencode` apply remain NOT VERIFIED in this sandbox (fake TUI host plus isolated temp HOME/XDG only); fresh independent verifier pass and remote push/PR/CI remain owner steps.

## Layer

Layer 1 TUI plugin/status code and docs plus layer 2 unit/fake-host verification/evidence/visual-proof gates.
