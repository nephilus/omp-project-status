# OpenCode TUI project-status panel (`opencode-project-status`)

`opencode/tui/{plugin.js,status.js,runtime.js}` is a read-only OpenCode V2
**TUI** plugin that shows ongoing project rows from the shared board in the
right session pane. `opencode/install-tui.mjs` installs it as its own
directory, separate from the server board plugin (`opencode/plugin.js` +
`opencode/install.mjs`, `omp-project-status`), and this feature drives the
installed copy through a fake TUI host in isolated temp HOME/XDG state.

## Loading and placement (OpenCode v2.5.1 API)

- **Installed layout / discovery** — OpenCode's TUI plugin loader scans
  directories under `<config>/plugins/` and resolves the `./tui` entry. The TUI
  installer writes its own directory `<config>/plugins/opencode-project-status/`
  containing `tui.js` (default export `{ id: "opencode-project-status", async
  setup(ctx) }`, matching the host's `Plugin.define` contract),
  `status.js`, `runtime.js`, and a copy of canonical `board.js`. It never
  touches `<config>/plugins/omp-project-status.js` or
  `<config>/lib/omp-project-status/`.
- **Preferred `session.panel` contribution** — setup calls
  `ctx.ui.slot({ append: "session.panel", render: (panel) => ... })`. The
  contribution is named `opencode-project-status.board` and renders only when
  `panel.name` equals that name; another plugin's panel renders nothing from
  this plugin. The host owns panel sizing, focus, and `panel`/`fullscreen`
  presentation; the panel input exposes reactive `name`, `sessionID`, `width`,
  `presentation`, `focused`, `focus`, `close`, and `toggleFullscreen`.
- **Auto-open and session-route behavior** — setup also contributes
  `ctx.ui.slot({ append: "app", render: () => ... })`. Its Solid effect tracks
  `ctx.ui.router.current()` (reactive getter) and calls
  `ctx.ui.panel.open("opencode-project-status.board")` whenever the route is
  `{ type: "session", sessionID }`. Entering a session route or changing the
  session auto-opens the panel for that session; on home/plugin routes
  `panel.open` returns `false`. OpenCode keeps panel selection in memory
  (`PanelProvider` client-local state); host APIs do not persist it to disk.
  The `app` effect reopens the panel on route entry and after a TUI restart
  while the plugin is active. Closing manually with the toggle stays closed on
  that route until the next session route change or toggle because the effect
  only tracks the route, not `panel.current()`. The panel slot renders only
  while the host has selected this panel for the active session.
- **Toggle command/keybinding** — setup registers
  `ctx.keymap.layer(() => ({ mode: "global", commands: [{ id:
  "opencode-project-status.toggle", title: "Toggle project status panel",
  group: "Project", palette: true, bind: "<leader>d", run() { ... } }] }))`.
  `<leader>d` is unused by the host's default keymap (default leader is
  `ctrl+x`; users may rebind leader). Running it in a session closes this
  plugin's active panel if it matches the current session, else opens it; on
  non-session routes it shows an info toast and does not call `panel.open`.
- **Why `session.panel` instead of `sidebar.content`** — the fallback
  `sidebar.content` slot is auto-rendered by the host's built-in sidebar at a
  fixed 42 columns (2 columns padding each side), and in default auto mode the
  host shows that sidebar only when the terminal is wider than 120 columns on
  root sessions (hidden on narrow terminals and child sessions; toggled by the
  host's `session.sidebar.toggle`, default `<leader>b`). While a plugin
  `session.panel` is active the host selects `panel` before `sidebar`. This
  plugin therefore uses the preferred `session.panel` surface and does not
  claim an always-visible sidebar; its panel auto-opens on session routes and
  can take the fullscreen presentation at any width via the host.
- **No Chief gating change / no writes** — the TUI plugin only reads the board
  for display. The existing server plugin's explicit live-Chief-session gating
  for `project_status` and `/project-status` is unchanged.
- **Real theme and OpenTUI surface (OpenCode v2.5.1)** — inspected the bundled
  `/usr/lib/opencode/opencode` (`opencode v2.5.1`) and used the same APIs as
  built-in TUI plugins: `context.theme` exposes semantic tokens
  `text.base`, `text.muted`, `text.faint`, `text.action.primary.*`,
  `text.feedback.{error,warning,success,info}.base`, `background.base`,
  `background.raised.{base,high}`, `surface`, and hue scales via the theme
  builder (`hue.accent.200`, `hue.interactive.200`, `hue.cyan.200`). The
  panel renders real OpenTUI `box`, `text`, `span`, and `b` nodes: `text`
  accepts `fg`/`attributes`/`wrapMode`, `span` accepts `style: { fg }`,
  `b` is bold, and `box` accepts flex/padding props. No raw ANSI escape codes
  or hardcoded colors are used. `resolveThemePalette` probes the semantic
  tokens first, then common nested/alias shapes (`tokens`, `colors`, `theme`
  roots, `hue.cyan.200`/`text.feedback.info.base`/`accent` for active, etc.),
  and returns undefined roles when the theme or token is missing so the host
  default foreground stays readable and glyph/bold hierarchy survives in
  fake-host/missing-theme contexts.

## Sub-features

- `opencode-tui.board.filter` — read-only board data through the canonical
  resolver (`boardPath` option for tests/embedding, then
  `OMP_PROJECT_STATUS_BOARD`, then config `boardPath` under
  `$XDG_CONFIG_HOME/omp-project-status/config.json` or
  `~/.config/omp-project-status/config.json`, then default
  `$XDG_STATE_HOME/omp-project-status/board.json` or
  `~/.local/state/omp-project-status/board.json`). Rows with status
  `deleted`/`archived` (case-insensitive, trimmed) or metadata
  `deleted: true`/`archived: true` are omitted; all other rows (`pending`,
  `active`, `blocked`, custom ongoing statuses) remain in board order.
- `opencode-tui.render` — visually distinct header `Project status · N`
  (visible project count) in bold accent with a width-matched `─` divider in
  the theme border color and one blank line, then visible rows in board order
  using the row `subject`, with one blank line between each project block (no
  leading/trailing blank beyond the header/divider separator and no trailing
  spaces on any line). Each block starts with a shape-distinct tone glyph and
  space (`✗` error, `!` warning, `✓` success, `●` active, `○` neutral),
  followed by inline `Name: detail` with the name before the first colon bold
  in `text.base` and detail in `text.muted`; continuation lines carry a
  two-column hanging indent aligned under the name (`  detail`). Tones are
  deterministic by priority error > warning > success > active > neutral,
  matching fail/failed/failing/error/blocked/red, warn/pending/await/open/
  deferred/parked/follow-up/not verified/not met/blocker(s), pass/passed/
  merged/green/verified/live/done/closed, and running/working/building/
  verifier/in progress/active/scheduled/queued/started; `blockers parked`
  stays warning. A blocked/error row status escalates to error and status
  supplies a tone when the subject is neutral. Subject whitespace and embedded
  newlines/tabs collapse to single spaces; each subject word-wraps at word
  boundaries to the panel content width (`width - 2` columns padding, minimum
  sane content width 4 columns) with two columns reserved for glyph/indent,
  preserving every word with no `…` truncation. Only a single unbreakable
  token wider than the content width is split into width-sized chunks. Wrapped
  continuation lines stay in their project block; width changes are read
  reactively and re-wrap. The heading stays single-line and may truncate with
  `…` at very narrow widths. Empty, missing, and deleted-only boards render
  header count 0, divider, and `No active rows.`; malformed JSON/schema/rows
  render header count 0, divider, `Project status unavailable` + `Board file
  is malformed.`; invalid config renders `Project status unavailable` +
  `Board config is invalid.` Messages and details wrap to width and never
  throw; error messages use the error tone, muted messages use detail color.
- `opencode-tui.refresh` — watches the resolved board directory with
  `fs.watch` for create/change/rename/delete (atomic board replacement is a
  rename), with a non-resetting debounce and an unref'd 250 ms poll fallback
  that discovers missing parent directories and acts as a cross-platform
  fallback. The panel effect also reads reactive `panel.sessionID`, so a
  session/route change re-reads the board even with no file event. Snapshot
  comparison avoids redundant signal updates; component cleanup stops the
  watcher.
- `opencode-tui.runtime` — inside OpenCode, `solid-js` and
  `@opentui/solid/jsx-runtime` resolve to the host runtime modules.
  `runtime.js` provides a minimal compatible signal/effect/JSX subset only
  when those host modules are unavailable in plain Node (unit tests and the
  fake TUI host drive); the plugin still calls the real host slot, keymap,
  router, and panel APIs.
- `opencode-tui.install` / `uninstall` — `opencode/install-tui.mjs` requires an
  explicit `--target-home` or `--config-dir`; `--target-home` resolves
  `$XDG_CONFIG_HOME/opencode` when set, else `<target-home>/.config/opencode`.
  It writes `plugins/opencode-project-status/{board.js,status.js,runtime.js,tui.js}`
  atomically as `0600` files in a `0700` directory and rewrites `status.js`'s
  source import from `../../src/board.js` to `./board.js`. Reinstall reports
  `unchanged`; foreign/modified files are refused. Uninstall removes only
  matching own files and empty directories it leaves, reports `absent` on
  rerun, and leaves server plugin/helper files, unrelated plugin directories,
  and omp/Pi sentinel files untouched.

## How to get to it (user POV)

```sh
node opencode/install-tui.mjs install --target-home <temp-home>
# or: node opencode/install-tui.mjs install --config-dir <opencode-config-dir>
```

Start OpenCode; in a session, the `Project status` panel auto-opens in the
right pane for the active session and shows each ongoing board row as a
word-wrapped block with blank lines between projects.
Press `<leader>d` (default leader `ctrl+x`) or run **Project status: Toggle
project status panel** from the command palette to close/reopen it. The board
is read from the shared path resolution above; point `OMP_PROJECT_STATUS_BOARD`
or the shared config at the board file. Uninstall with
`node opencode/install-tui.mjs uninstall --target-home <temp-home>` (or
`--config-dir`).

## Driving it

Preconditions: `verify.sh doctor` exit 0. Run
`bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive opencode-tui`.

The driver uses `<scratch>/opencode-tui/{home,config,state}` with temp `HOME`,
`XDG_CONFIG_HOME`, `XDG_STATE_HOME`, and `OMP_PROJECT_STATUS_BOARD`. It seeds
server plugin/helper and unrelated TUI plugin sentinels plus omp/Pi sentinels,
then:

1. Runs `opencode/install-tui.mjs install --target-home <temp-home>` twice
   (created then unchanged), saving installed files in
   `verify/opencode-tui-installed-files.txt`.
2. Runs `scripts/opencode-tui-drive.mjs`, which imports the installed
   `.../plugins/opencode-project-status/tui.js` default plugin and builds a
   fake TUI host matching the real API surface (`ui.slot` placement
   validation, reactive `ui.router.current`, `ui.panel.open/close/current`
   session-route semantics, `ui.toast.show`, `keymap.layer`, real-shaped
   `context.theme` semantic tokens). It verifies slot registration
   (`append=app`, `append=session.panel`), keymap command
   (`opencode-project-status.toggle`, `<leader>d`, palette), no auto-open on
   home, auto-open on session route, toggle close/open, auto-open on session
   route change, styled board-order rendering (header count + accent/bold,
   border divider, blank separator, tone glyphs/colors for representative
   real-board subjects plus pending/active/blocked/neutral, bold project name,
   muted detail, two-column hanging indent, theme token assertions on real
   JSX tree props), deleted/archived exclusion, newline/tab collapse, word
   wrapping with blank project-block separators, long-token fallback,
   narrow-width re-wrap with hanging indent and content preservation, reactive
   width change back to wide, no trailing spaces, missing-theme fallback (same
   text/bold hierarchy, no hardcoded colors), non-matching panel name rendering
   nothing, missing/malformed boards, reactive board file refresh (watcher),
   and session-change refresh (watcher disabled), writing board fixtures with
   the installed `board.js`.
3. Runs `opencode/install-tui.mjs uninstall` twice; checks remove matching
   files/dir only, leave server plugin/helper + unrelated plugin + omp/Pi
   sentinels intact, and report `absent` on rerun.

`checks.mjs opencode-tui` asserts step exits, layout/modes/import rewrite,
install/idempotence, drive output (registration, auto-open/toggle/route,
styled header/divider/tone/name/detail JSX props and theme colors, filtered/
ordered wrapped blocks with blank separators and hanging indent, width re-wrap
without content loss, missing-theme fallback, empty/malformed, watcher/session
refresh, board modes), and uninstall cleanup/idempotence.

## Gotchas

- The TUI installer is deliberately separate from `opencode/install.mjs`; do
  not install TUI files into the server plugin's `lib/omp-project-status` or
  overwrite `plugins/omp-project-status.js`. Uninstall leaves server files
  untouched.
- Never run either installer against real `~/.config/opencode`; tests and
  drives use temp HOME/XDG targets only.
- The fake TUI host exercises the real documented V2 TUI plugin contract
  (`@opencode/plugin/tui` slot/keymap/router/panel context) but is not a live
  OpenCode TUI process. `runtime.js` uses the Node fallback only because
  `solid-js`/`@opentui/solid` host modules are absent outside OpenCode.
- OpenCode panel selection is client-local in-memory state; there is no
  persistence API in OpenCode v2.5.1. Auto-open is implemented by an `app` slot
  effect reacting to session routes; a manually closed panel reopens on the
  next session route change/restart, not by writing host state.
- `sidebar.content` is not always visible: host sidebar is gated by width/root
  session/config and fixed width; this plugin chooses `session.panel` as the
  preferred contribution and documents that limit instead of overclaiming.
- Live OpenCode TUI runtime loading/render of this plugin and live
  `~/.config/opencode` apply are owner host steps and **NOT VERIFIED** in this
  sandbox. The existing `drive opencode` real-runtime attempt still records
  the sandbox localhost bind denial (`permission denied 127.0.0.1:0`); the
  TUI drive is fake-host + install/uninstall evidence only.
