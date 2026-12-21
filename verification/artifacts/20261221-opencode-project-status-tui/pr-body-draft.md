# feat(opencode): add read-only project status TUI panel plugin

## Finish condition

Add a decoupled OpenCode V2 TUI plugin `opencode-project-status` that displays ongoing project rows from the shared board as one status line each in OpenCode's right session pane, using the real supported `session.panel` placement with auto-open on session routes and a global toggle command/keybinding, while leaving the existing `omp-project-status` server plugin and Chief-session gating unchanged. Ship unit tests, fake TUI host drive/checks, docs/feature map, install/uninstall isolation, committed evidence, report, and visual proof on local commits only.

## Why

The existing OpenCode board plugin is a server plugin that exposes `project_status` and `/project-status` gated to the live Chief session; it does not provide a visible ongoing-status surface in the TUI. Operators need a read-only panel showing standing project rows without confusing them with the native session `todo` tool or coupling TUI files to the server plugin install path.

## What changed

- Added `opencode/tui/plugin.js`, `opencode/tui/status.js`, and `opencode/tui/runtime.js` with a read-only board snapshot model, deleted/archived filtering, one-line subject compaction and width truncation, missing/empty/malformed/invalid-config safety, reactive watcher/refresh, real TUI `session.panel` + `app` slots, and a global `<leader>d` keymap toggle (`opencode-project-status.toggle`).
- Chosen placement is the preferred `session.panel` contribution named `opencode-project-status.board`, auto-opened by an `app` slot Solid effect tracking `ctx.ui.router.current()` on session routes. Documented OpenCode v2.5.1 limits: panel selection is client-local in memory (no disk persistence API), manual close stays closed on that route until the next session route change/toggle, and `sidebar.content` is not always visible (fixed 42 columns, default auto sidebar requires terminal wider than 120 columns and root session, toggled by host `<leader>b`).
- Added separate `opencode/install-tui.mjs` with explicit `--target-home`/`--config-dir` targets writing only `<config>/plugins/opencode-project-status/{board.js,status.js,runtime.js,tui.js}` (`0600` files in `0700` dir, atomic, import rewrite, idempotent, refusal of foreign/modified targets, uninstall only its own files/dirs). Existing server plugin/helpers and unrelated/Pi/omp sentinels remain untouched.
- Added `test/opencode-tui-{status,plugin,install}.test.js`, fake TUI host drive `scripts/opencode-tui-drive.mjs`, `verify.sh drive opencode-tui`, `checks.mjs opencode-tui`, and docs in `README.md`, `SKILL.md`, `features/README.md`, and `features/opencode-project-status-tui.md`.

## Scope

Only this worktree and its verification artifacts were changed. No live `~/.config/opencode`, live board/chief state, `~/.pi`, `~/.moshi`, `~/.config/pi`, host configs, timers, other repos, or shared git refs were modified; no push, PR, or merge was performed. Existing server plugin id `omp-project-status`, `project_status` tool, `/project-status` command, Chief-session gating, and native `todo` behavior are unchanged.

## Tradeoffs

- `session.panel` was chosen over `sidebar.content` because the host sidebar is fixed-width and conditionally visible, while a session panel is the preferred contribution and can auto-open on session routes. The cost is that panel selection is in-memory in OpenCode v2.5.1, so persistence across restarts requires the route auto-open effect and manual close lasts for the current route until the next route change/toggle.
- `runtime.js` uses host `solid-js`/`@opentui/solid/jsx-runtime` inside OpenCode and a minimal fallback shim only when those host modules are absent in plain Node tests/fake-host drives, so unit tests remain dependency-free without faking OpenCode's slot/keymap/router/panel APIs.
- Rows filter only deleted/archived statuses (plus metadata flags) rather than a narrow active/pending whitelist, preserving pending/active/blocked/custom ongoing statuses in board order.

## Blast Radius

Adds only new TUI plugin/installer/test/drive and docs files plus harness dispatch/check extensions. Existing omp extension tool/RPC, migration CLI, pilot profile staging/launcher/discovery, and OpenCode server plugin install/upsert/list/update/delete/command/gating/uninstall paths all re-ran green in the full verify run. Live host/TUI runtime behavior is not touched by tests; only temp HOME/XDG fixtures are used.

## Verification

- artifact: `verification/artifacts/20261221-opencode-project-status-tui/report.md` — builder report with placement evidence, install/drive outputs, commands, counts, and NOT VERIFIED limits
- artifact: `verification/artifacts/20261221-opencode-project-status-tui/verify/assertions.log` — 179 PASS, 0 FAIL assertions across all suites, including 16 `opencode-tui.*` assertions
- artifact: `verification/artifacts/20261221-opencode-project-status-tui/verify/opencode-tui-drive.log` — installed plugin fake TUI host drive output ending `DRIVE_OK`
- artifact: `verification/artifacts/20261221-opencode-project-status-tui/verify/opencode-tui-installed-modes.txt` — installed TUI dir 700 and files 600
- artifact: `verification/artifacts/20261221-opencode-project-status-tui/verify/opencode-tui-install.log` — temp-HOME install created four own files only
- artifact: `verification/artifacts/20261221-opencode-project-status-tui/verify/opencode-tui-uninstall.log` — uninstall removed only own files/dirs, server/unrelated/Pi/omp sentinels remain
- command: `npm test` — 41 tests, 41 passed, 0 failed
- command: `env VERIFY_RUN_ID=20261221-opencode-project-status-tui bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive opencode-tui` — exit 0, 16 assertions passed, 0 failed
- command: `env VERIFY_RUN_ID=20261221-opencode-project-status-tui bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` — exit 0, 179 assertions passed, 0 failed, 56 steps, scratch cleaned
- command: `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` — `evidence OK`
- command: `bash ~/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh . --ship` — `READY (ship mode)`

## Visual proof

- visual: `verification/artifacts/20261221-opencode-project-status-tui/visual-proof/verify-drive.png` — rendered terminal proof of real verification outputs including the OpenCode TUI install/drive/uninstall section and assertions; captured 2026-12-21T04:07:42Z with `capture-proof terminal` from `verify/summary.txt`; 1,361,060 bytes, valid PNG magic `89504e470d0a1a0a`; limits: headless/fake-host output rendered to a terminal-style PNG with `--max-lines 500`, not an interactive TUI screenshot; live OpenCode TUI loading is NOT VERIFIED due sandbox/scope.

## Independent verifier

- agent/session: pending fresh independent verifier (builder did not write `verifier-report.md`)
- verdict: pending

## Deferrals

Live OpenCode TUI runtime discovery/rendering and real `~/.config/opencode` apply are NOT VERIFIED in this sandbox (fake TUI host plus static OpenCode v2.5.1 API/placement inspection only; existing isolated OpenCode runtime still hits the sandbox localhost bind denial `permission denied 127.0.0.1:0`); owner/Chief must install and verify in the live TUI. Fresh independent verifier pass is pending. Native `todo` tool and existing server plugin/Chief gating were intentionally left unchanged.

## Layer

Layer 1 repo TUI plugin/installer/tests/verify-skill docs plus layer 2 mechanical verification/evidence/visual-proof gates.
