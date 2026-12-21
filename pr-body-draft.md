# feat(opencode): style TUI project status panel with theme hierarchy

## Finish condition
The OpenCode right-pane `opencode-project-status` panel renders a theme-aware hierarchy (bold accent `Project status · N` header, border divider, shape-distinct tone glyphs, bold names, muted detail with hanging indent, blank block spacing), keeps all existing plugin/slot/toggle/board/refresh/install behavior, and ships tests, fake-host drive/checks, docs, report, PR draft, and visual proof.

## Why
The live panel was readable after the wrap/spacing fix but visually plain, making project state slow to scan at a glance; operators need clear header/count, distinct status markers, and emphasized names/detail that follow the active OpenCode theme.

## What changed
- `opencode/tui/status.js`: deterministic tone derivation (error > warning > success > active > neutral), name/detail parsing, hanging-indent panel model, and robust `context.theme` palette resolution with readable missing-theme fallback and no hardcoded colors.
- `opencode/tui/plugin.js`: real OpenTUI `box`/`text`/`span`/`b` styling with bold accent header `Project status · N`, border `─` divider, tone glyphs (`✗ ! ✓ ● ○`) with theme colors, bold names, muted detail, two-column continuation indent, and blank lines between projects.
- Tests/drive/docs: styled JSX prop, tone, width, missing-theme, refresh, empty/malformed, order/filter coverage; fake-host real-shaped theme fixture, style/narrow/fallback assertions, visual proof output; `README.md` and verify skill/features updated.

## Scope
Only this worktree and verification artifacts changed. No live `~/.config/opencode`, board/chief state, `~/.pi`, `~/.moshi`, host config, timers, or other repos touched; no push, PR, or merge. Plugin id, `session.panel`/`app` auto-open, `<leader>d`, board resolution/watcher/session refresh, filtering/order, install-tui path, server plugin/`project_status`/`/project-status`/Chief gating unchanged.

## Tradeoffs
Two columns are reserved for glyph/indent (slightly earlier wrap; all words preserved); tone derivation is deterministic heuristics with status escalation/fallback (`blockers parked` stays warning; blocked/fail/error/red are error); missing/partial theme emits no color props instead of hardcoded fallback colors.

## Blast Radius
Confined to the TUI status renderer/plugin styling, TUI unit tests, fake-host drive/checks, docs, and artifacts. No new dependency, write path, or live host file; all prior omp/CLI/migration/pilot/OpenCode server/gating/TUI install suites re-ran green.

## Verification
- artifact: `verification/artifacts/20261221-opencode-project-panel-styling/report.md` — builder report with API findings, exact layout, commands, 182/0 verify assertions summary, and NOT VERIFIED limits
- artifact: `verification/artifacts/20261221-opencode-project-panel-styling/verify/opencode-tui-drive.log` — installed fake TUI host drive with styled render, style props, narrow re-wrap, fallback, refresh, `DRIVE_OK`
- command: `npm test` — 50 tests, 50 passed, 0 failed
- command: `env VERIFY_RUN_ID=20261221-opencode-project-panel-styling bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` — exit 0, 182 assertions passed, 0 failed, scratch cleaned
- command: `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` — `evidence OK`
- command: `bash ~/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh . --ship` — `READY (ship mode)`

## Visual proof
- visual: `verification/artifacts/20261221-opencode-project-panel-styling/visual-proof/verify-drive.png` — rendered terminal proof of styled header/divider/glyphs/names/muted detail/hanging indent/blank spacing plus verify logs; capture 2026-12-21 via `capture-proof terminal`; limits: fake-host/headless, live TUI screenshot NOT VERIFIED (owner/Chief post-install step)

## Independent verifier
- agent/session: pending fresh independent verifier (builder did not write `verifier-report.md`)
- verdict: pending

## Deferrals
Live OpenCode TUI runtime/screenshot and live `~/.config/opencode` apply remain NOT VERIFIED in this sandbox; fresh independent verifier pass, remote push/PR/CI, and post-merge live capture are owner steps.
