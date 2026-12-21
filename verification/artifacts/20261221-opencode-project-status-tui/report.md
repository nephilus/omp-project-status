# OpenCode project-status TUI panel plugin report

Run ID: `20261221-opencode-project-status-tui`
Date: 2026-12-21
Branch: `feat/opencode-project-status-tui` from `origin/main` (`181e4b8`)
Implementation HEAD: `358cb91b832250768462958d7d6c902151c81356`

## Goal and finish condition

Add a decoupled, read-only OpenCode V2 **TUI** plugin named
`opencode-project-status` that displays ongoing project rows from the shared
board as one-line statuses in OpenCode's right session pane, without changing
the existing `omp-project-status` server plugin (`opencode/plugin.js` +
`opencode/install.mjs`) or its Chief-session gating. The plugin uses the real
supported TUI slot/keymap/router/panel API, chooses and documents the preferred
`session.panel` placement with auto-open on session routes plus a toggle
command/keybinding, reads the same board resolution order as the shared board
helper, is safe for missing/empty/malformed boards, refreshes on board file and
session/route changes, installs/uninstalls idempotently under a separate
`opencode-project-status` path, and ships unit, fake-host drive, docs, report,
visual proof, and local commit evidence.

## What changed

- **TUI plugin source** — `opencode/tui/plugin.js`, `opencode/tui/status.js`,
  `opencode/tui/runtime.js`.
  - Default export `{ id: "opencode-project-status", async setup(ctx) }`.
  - Registers `ctx.ui.slot({ append: "session.panel", ... })` for panel
    contribution `opencode-project-status.board`, and an `append: "app"` slot
    whose Solid effect tracks `ctx.ui.router.current()` and calls
    `ctx.ui.panel.open("opencode-project-status.board")` on session routes.
  - Registers one global keymap layer command
    `opencode-project-status.toggle` (palette title "Toggle project status
    panel", bind `<leader>d`) that closes this panel when active for the
    current session route, otherwise opens it; non-session routes show an info
    toast and never call `open`.
  - Reads the board read-only through canonical `resolveBoardPath`/`readBoard`
    (`boardPath` option for tests/embedding, then `OMP_PROJECT_STATUS_BOARD`,
    config `boardPath`, then default). Rows with status `deleted`/`archived`
    (case-insensitive, trimmed) or metadata `deleted: true`/`archived: true` are
    omitted; pending/active/blocked/custom ongoing rows remain in board order.
  - Renders header `Project status` plus one text line per visible row using the
    row `subject`; subjects are compacted to one line and every line is
    truncated to panel `width - 2` columns with `…`. Missing/empty/deleted-only
    boards render `No active rows.`; malformed/invalid boards render
    `Project status unavailable` with a safe detail line and never throw.
  - Watches the resolved board directory with `fs.watch` for
    create/change/rename/delete plus a non-resetting debounced refresh, with an
    unref'd 250 ms poll fallback for missing parent directories and
    cross-platform fallback. The panel also re-reads on reactive
    `panel.sessionID` changes, and cleanup stops the watcher.
  - `runtime.js` uses host `solid-js` and `@opentui/solid/jsx-runtime` inside
    OpenCode (with default-export unwrapping if needed) and a minimal compatible
    signal/effect/JSX shim only when those modules are absent in plain Node
    unit/fake-host runs.
- **Separate installer/uninstaller** — `opencode/install-tui.mjs`. Explicit
  `--target-home <dir>` or `--config-dir <dir>` only; writes
  `<config-dir>/plugins/opencode-project-status/{board.js,status.js,runtime.js,tui.js}`
  atomically as `0600` files in a `0700` directory, rewriting `status.js`'s
  import from `../../src/board.js` to `./board.js`. Reinstall reports
  `unchanged`; differing/foreign/modified/non-regular files are refused.
  Uninstall removes only matching own files and empty directories it leaves,
  reports `absent` on rerun, and never touches
  `<config>/plugins/omp-project-status.js`, `<config>/lib/omp-project-status/`,
  unrelated plugin directories, or omp/Pi sentinels.
- **Unit tests** — `test/opencode-tui-status.test.js`,
  `test/opencode-tui-plugin.test.js`, `test/opencode-tui-install.test.js`
  covering board resolution/filtering/order/one-line formatting/truncation,
  missing/empty/deleted-only/malformed/invalid-config safety, watcher
  create/replace/delete/missing-parent/dispose, fake TUI host slot and keymap
  registration, auto-open/toggle/route behavior, reactive rendering/width and
  non-matching panel behavior, file/session refresh, and installer/uninstaller
  idempotence/isolation/refusal cases.
- **Verification harness** — added
  `.agents/skills/verify-omp-project-status/scripts/opencode-tui-drive.mjs`
  (fake TUI host implementing placement validation, reactive router, panel
  open/close/current session semantics, toasts, and keymap layers, importing
  the installed plugin), plus `drive opencode-tui` in `scripts/verify.sh` and
  `checks.mjs opencode-tui` assertions.
- **Docs and feature map** — updated `README.md`,
  `.agents/skills/verify-omp-project-status/SKILL.md`,
  `.agents/skills/verify-omp-project-status/features/README.md`; added
  `.agents/skills/verify-omp-project-status/features/opencode-project-status-tui.md`.

## Placement choice and evidence

OpenCode v2.5.1's bundled TUI plugin API exposes slot placements
`prepend|append|before|after|replace`, slot names including `session.panel`
and `sidebar.content`, a client-local panel provider (`open`, `close`,
`current`, in-memory selection), and `keymap.layer` global commands.

Chosen placement: **preferred `session.panel` contribution** named
`opencode-project-status.board`, auto-opened by the `app` slot route effect on
session routes, with global command/keybinding toggle. Evidence and limits:

- The built-in `sidebar.content` slot is auto-rendered only inside the host's
  built-in sidebar at a fixed 42-column width; in default auto mode the host
  shows that sidebar only when the terminal is wider than 120 columns on root
  sessions (hidden on narrow terminals and child sessions; toggled by the
  host's `session.sidebar.toggle`, default `<leader>b`). It is therefore not
  always visible.
- An active plugin `session.panel` takes precedence over the sidebar in the
  host's session layout. The host owns panel sizing/focus and keeps panel
  selection only in memory; there is no disk-persistence API in v2.5.1. The
  plugin therefore reopens on session route entry and documents that a manual
  close stays closed on that route until the next session route change or
  toggle.
- `<leader>d` is unused by host default keybindings (default leader `ctrl+x`;
  users may rebind leader), and the toggle is also exposed in the command
  palette.
- The plugin does not claim always-visible sidebar content or a live
  interactive TUI screenshot.

## Board data, filtering, and refresh behavior

Board resolution is the shared canonical order: explicit `boardPath` option
(tests/embedding only), `OMP_PROJECT_STATUS_BOARD`, config `boardPath` under
`$XDG_CONFIG_HOME/omp-project-status/config.json` or
`~/.config/omp-project-status/config.json`, then
`$XDG_STATE_HOME/omp-project-status/board.json` or
`~/.local/state/omp-project-status/board.json`. No `/home/...` path is
hardcoded in source, scripts, or docs; installs and drives use temp HOME/XDG
targets.

The TUI plugin only reads the board (and config); it never writes board or
chief state. Server plugin tool/command behavior and explicit live-Chief
gating are unchanged, and the native `todo` tool is untouched.

## Commands and results

| Command | Result |
| --- | --- |
| `npm test` | PASS — 41 tests, 41 passed, 0 failed |
| `env VERIFY_RUN_ID=20261221-opencode-project-status-tui bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive opencode-tui` | PASS — 16 `opencode-tui.*` assertions, 0 failed, drive exit 0 (`DRIVE_OK`) |
| `env VERIFY_RUN_ID=20261221-opencode-project-status-tui bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` | PASS — exit 0, 179 assertions passed, 0 failed, 56 recorded steps, scratch cleaned |
| `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` | PASS — `evidence OK` after artifact commit |
| `git diff --check` | PASS — no whitespace errors |
| `bash ~/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh . --ship` | PASS — `READY (ship mode)` after artifact commit and clean worktree |

## Install/uninstall results (temp HOME/XDG)

`verify/opencode-tui-install.log`:

- `created` `.../plugins/opencode-project-status/{board.js,status.js,runtime.js,tui.js}`
- `config_dir=.../opencode-tui/config/opencode`
- installed files/modes (`verify/opencode-tui-installed-modes.txt`): directory
  `700`, all four files `600`; `status.js` import rewritten to `./board.js`.
- seeded server plugin/helper (`plugins/omp-project-status.js`,
  `lib/omp-project-status/board.js`), unrelated `plugins/someone-else/tui.js`,
  and Pi/omp sentinel files remained present.

`verify/opencode-tui-install-idempotent.log`: all four files `unchanged`.

`verify/opencode-tui-uninstall.log`: all four own files `removed` (own
directory and empty `plugins/` cleanup only); seeded server/unrelated/Pi/omp
files remained.

`verify/opencode-tui-uninstall-idempotent.log`: all four files `absent`.

## Fake TUI host drive output

`verify/opencode-tui-drive.log` (exit 0, ends `DRIVE_OK`):

- `PLUGIN_ID opencode-project-status`
- `SLOTS append=app,append=session.panel`
- `KEYMAP mode=global command=opencode-project-status.toggle bind=<leader>d palette=true`
- `AUTO_OPEN_HOME=undefined`
- `PANEL_OPEN name=opencode-project-status.board session=verify-session-1`
- `TOGGLE_CLOSE=closed`, `TOGGLE_OPEN=open`
- `ROUTE_PANEL_SESSION=verify-session-2`
- `PANEL_TEXT_JSON=["Project status","verify-tui: pending row","verify-tui: active row continued","verify-tui: blocked row"]`
  (deleted/archived rows omitted, board order preserved, newline collapsed)
- `NARROW_TEXT_JSON=["Project s…","verify-tu…","verify-tu…","verify-tu…"]`,
  `NARROW_MAX=10`, `OTHER_PANEL_TEXT_JSON=[]`
- `MISSING_TEXT_JSON=["Project status","No active rows."]`
- `MALFORMED_TEXT_JSON=["Project status","Project status unavailable","Board file is malformed."]`
- `REFRESH_BEFORE_JSON=["Project status","refresh: before"]`,
  `REFRESH_AFTER_JSON=["Project status","refresh: after","refresh: added"]`
- `SESSION_REFRESH_BEFORE_JSON=["Project status","session: before"]`,
  `SESSION_REFRESH_AFTER_JSON=["Project status","session: after"]`

## Full verify output summary

`verify/summary.txt` contains doctor output, all 56 steps with exit codes and
commands, unit test tail, all assertions, canonical board JSON, RPC
`/project-status` output, migration CLI logs including `--exclude-deleted`,
installed OpenCode board plugin fake-host drives and Chief gating regressions,
new OpenCode TUI install/drive/uninstall logs, real OpenCode isolated runtime
sandbox bind denial, pilot staging/launcher/real profile extension discovery,
and staged Chief profile config.

`verify/assertions.log`: **179 PASS, 0 FAIL** across doctor/tool/command/
migration/pilot/OpenCode server plugin/OpenCode TUI plugin/visual categories
(tool 15, command 4, migration 24, pilot 17, opencode 60, opencode-tui 16,
visual 4, doctor 38, unit-tests step 1). `verify/doctor.log` records
`doctor failed=0`; scratch cleaned at end of `verify.sh all`.

## Visual proof

- `visual-proof/verify-drive.png` — rendered terminal proof from
  `verify/summary.txt` via `~/.agents/pstack/enforce/capture-proof terminal`,
  captured 2026-12-21T04:07:42Z, 1,361,060 bytes, 1216x10888, valid PNG magic
  `89504e470d0a1a0a`, exit 0. Includes the new OpenCode TUI install/drive/
  uninstall section and all key assertions; capture used `--max-lines 500`.
- `visual-proof/index.md` — capture command, timestamp, source logs, and
  limits (headless print/RPC/CLI/fake-host outputs rendered to a terminal-style
  PNG, not an interactive TUI screenshot; live OpenCode TUI loading NOT
  VERIFIED).

## Verified vs NOT VERIFIED

Verified: unit tests (`41/41`), full isolated verify run (`179/179`
assertions, `0` failed, `56` steps, exit 0, scratch cleaned), installed TUI
plugin layout/modes/import rewrite, idempotent install/uninstall with isolation
from server plugin/helpers/unrelated/Pi/omp sentinels, fake TUI host registration
of `session.panel`/`app` slots and `<leader>d` keymap command, home no-auto-open
vs session auto-open/toggle/route behavior, filtered/ordered/one-line rendering,
width truncation and non-matching panel behavior, missing/malformed board
safety, board-file watcher refresh and session-change refresh, and all
pre-existing omp/RPC/migration/pilot/OpenCode server plugin drives green.

NOT VERIFIED:

- Live OpenCode TUI runtime loading/discovery/rendering of the installed panel
  plugin and the actual interactive OpenCode TUI layout/keybinding experience
  are **NOT VERIFIED** here. The sandbox does not run a live interactive TUI,
  and the existing isolated `opencode run` attempt is still blocked by the
  sandbox localhost bind denial (`permission denied 127.0.0.1:0`, recorded in
  `verify/opencode-real-runtime.log` and
  `verify/opencode-real-runtime-server.log`). Evidence for this feature is
  static OpenCode v2.5.1 bundled-API/placement inspection plus the installed
  plugin driven through the fake TUI host.
- Live host apply into real `~/.config/opencode`, live board/chief state,
  `~/.pi`, `~/.moshi`, `~/.config/pi`, host configs, timers, and other repos
  were deliberately not touched or inspected; owner/Chief must run installation
  and live TUI verification on the host.
- Fresh independent verifier pass is NOT VERIFIED here; a separate fresh
  verifier will verify and add `verifier-report.md`. This report is the builder
  report only; no `verifier-report.md` was written.
- Remote push, PR creation, merge, and GitHub CI were not performed per scope.

## Decisions

See `decisions.tsv` for the timestamped decision trail.

## Commit gates and worktree note

- `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict`
  — PASS, `evidence OK`, exit 0 on final `origin/main..HEAD` (implementation
  commit `358cb91` plus the docs/evidence artifact commit; every commit carries
  a resolvable local `Evidence:` line).
- `git diff --check` — PASS, exit 0.
- `bash ~/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh . --ship`
  — PASS, `READY (ship mode)`, exit 0 on final branch with clean worktree.
- The shared worktree gitdir is read-only under this sandbox, so local commits
  were made via the existing worktree-local git metadata pattern: the
  gitignored `.git-local/` directory stores local refs/new objects and reads
  base objects through `objects/info/alternates` from the shared repo. No
  shared repo file or ref was modified; `git log`, `git diff`, and
  `evidence-check` in the worktree resolve branch and `origin/main` normally.
  No personal absolute path is hardcoded in source, install scripts, tests, or
  docs.
