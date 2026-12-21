# omp-project-status

A small omp extension, OpenCode V2 board plugin, and migration CLI for a static, file-backed project status board.

- No daemon, no server, no shared-state service: one readable JSON file on disk.
- Agent tool `project_status` (`list`, `upsert`, `delete`) with readable row output.
- TUI command `/project-status` for viewing the board.
- OpenCode V2 server plugin (`opencode/plugin.js`) for the same board file, with explicit install/uninstall (`opencode/install.mjs`).
- OpenCode V2 TUI panel plugin (`opencode/tui/`) showing ongoing board rows in the session right pane, with a separate install/uninstall path (`opencode/install-tui.mjs`).
- Pi `rpiv-todo` migration helpers: export the latest snapshot from a Pi session JSONL to board JSON (lossless by default, or `--exclude-deleted` to drop tombstones), and restore board JSON back to a Pi-loadable session snapshot.
- omp Chief pilot swap/rollback package (`pilot/` scripts and [docs/chief-pilot.md](docs/chief-pilot.md)).
- MIT licensed, dependency-free Node.js (>= 22).

The native `todo` tool stays untouched: use `todo` for live session task tracking and `project_status` for standing project rows.

## Quick start

```sh
npm test
npm run example
```

Load the extension in an omp session:

```sh
omp -e ./src/extension.js
```

Point it at a specific board file (otherwise the default path below is used):

```sh
OMP_PROJECT_STATUS_BOARD="$PWD/.tmp/board.json" omp -e ./src/extension.js
```

The package manifest also exposes `pi.extensions` at `./src/extension.js` for package-aware installs. The migration CLI is `node bin/omp-project-status.mjs` (`npm link` exposes `omp-project-status`).

## Board path resolution

1. `projectStatusExtension` option `boardPath` (tests/embedding only)
2. `OMP_PROJECT_STATUS_BOARD` environment variable
3. `boardPath` in `$XDG_CONFIG_HOME/omp-project-status/config.json` or `~/.config/omp-project-status/config.json` (relative paths resolve from the config file's directory)
4. Default: `$XDG_STATE_HOME/omp-project-status/board.json` or `~/.local/state/omp-project-status/board.json`

Writes create a missing board directory with mode `0700`, then atomically replace the JSON file via a same-directory temporary file with mode `0600` and `fsync` + `rename`. Existing parent directories are not chmodded. The file is plain readable JSON; do not put secrets in row subjects or descriptions.

Single-writer / last-write-wins: atomic replacement prevents partial files, but there is no lock between concurrent writers.

## Extension surface

Tool `project_status`:

| `action` | Required fields | Result |
| --- | --- | --- |
| `list` | — | Readable board text plus structured details (`boardPath`, `rows`, `count`, `updatedAt`, `nextId`) |
| `upsert` | `subject` when creating | Updates row `id` or creates a row with the next id; defaults new `status` to `pending`; preserves `owner` and `metadata` on update |
| `delete` | `id` | Deletes an existing row |

Row fields: `id` (positive integer), `subject` (status line such as `project-name: concise current state`), `status`, `description` (current detail), `owner`, `metadata` (preserved from Pi migration), `updatedAt` (ISO timestamp).

Command `/project-status` shows the same readable board text via `ctx.ui.notify(text, "info")`.

## OpenCode adapter (V2 plugin)

`opencode/plugin.js` is a zero-dependency OpenCode V2 plugin exporting
`{ id: "omp-project-status", async setup(ctx) {} }`. It registers the same
`project_status` tool (`list`, `upsert`, `delete` with the same input schema and
text/details) and the `/project-status` command. Both the omp extension and the
OpenCode adapter call the shared board action layer in `src/board-actions.js`,
which calls the canonical `src/board.js` store: same path resolution, schema
validation, row semantics, atomic `0600` writes in a `0700` new parent, and
fail-closed validation errors.

OpenCode tool results use the V2 shape `{ content: <text>, details: <details> }`,
where `content` matches the omp tool text and `details` matches the omp details
object. The command calls `ctx.ui.notify(text, "info")` when `ctx.ui.notify` is
available (the server plugin context does not provide it by default), otherwise
writes the formatted board to stdout; it also returns the text.

### Chief-session gating

Unlike the omp extension, which only loads in the Chief profile, an OpenCode
plugin installed under the global config directory is loaded for every OpenCode
session (including workers/subagents). The adapter therefore gates the tool and
command to the current Chief session: it reads
`$MOSHI_STATE_DIR/chief.json` or `~/.local/state/moshi/chief.json` read-only and
compares the session id in explicit live Chief fields (`chief.sessionId`,
`chief.sessionID`, `chief.session_id`, `chief.session`, or top-level fallbacks
`chiefSessionId`/`chiefSessionID`/`sessionId`/`sessionID`/`session_id`/`session`)
against the OpenCode `context.sessionID` (or command invocation `sessionID`).
Session ids stored under `ended[]`, `nextTask`, or arbitrary task records never
authorize a session. Missing, malformed, or mismatched `chief.json` and a
missing session id are a silent no-op: the tool returns `{ content: "" }`, the
command returns `""` with no notify/stdout, nothing is written, and `chief.json`
is never modified. Tests cover matching, missing, mismatched, and real-shaped
`chief.json` with ended/nextTask session ids.

### Installation layout

Install/uninstall only runs with an explicit target; no default host write:

```sh
node opencode/install.mjs install --target-home <dir>
node opencode/install.mjs uninstall --target-home <dir>
# or: node opencode/install.mjs install --config-dir <opencode-config-dir>
```

`--target-home <dir>` resolves the OpenCode config directory as
`$XDG_CONFIG_HOME/opencode` when `XDG_CONFIG_HOME` is set, else
`<dir>/.config/opencode`. The install layout is:

- `<config>/plugins/omp-project-status.js` — plugin source; its import is
  rewritten to the installed shared helper so it is portable and has no repo
  path dependency.
- `<config>/lib/omp-project-status/board-actions.js` — copy of
  `src/board-actions.js`.
- `<config>/lib/omp-project-status/board.js` — copy of canonical `src/board.js`.

Install is idempotent (`created` then `unchanged`); an existing file with
different content is refused instead of overwritten. Uninstall removes only
files whose content matches the installed plugin/helper, removes empty helper
directories it leaves behind, and leaves unrelated plugins/lib files and all
omp/Pi files untouched. Run it with temp `HOME`/`XDG_*` for tests. Real OpenCode
server loading of the installed plugin is an owner host step and is NOT
VERIFIED in this repo's sandbox; the installed file is imported and exercised
by an isolated fake OpenCode V2 host drive.

### OpenCode TUI panel plugin (`opencode-project-status`)

`opencode/tui/{plugin.js,status.js,runtime.js}` is a separate read-only OpenCode
V2 **TUI** plugin, installed into its own directory by
`opencode/install-tui.mjs` (it never touches the server plugin files above):

```sh
node opencode/install-tui.mjs install --target-home <dir>
node opencode/install-tui.mjs uninstall --target-home <dir>
# or: node opencode/install-tui.mjs install --config-dir <opencode-config-dir>
```

Installed layout under `<config>/plugins/opencode-project-status/`:
`tui.js` (default export `{ id: "opencode-project-status", setup(ctx) }`),
`status.js`, `runtime.js`, and a copy of canonical `board.js`. OpenCode's TUI
loader discovers plugin directories under `plugins/` and resolves `./tui`;
install/uninstall is explicit-target only, atomic `0600` files in `0700` dirs,
idempotent, refuses foreign/modified files, and removes only its own files and
empty dirs.

Placement and visible behavior:

- **Preferred `session.panel`** contribution named
  `opencode-project-status.board`. An `app` slot effect tracks
  `ctx.ui.router.current()` and calls `ctx.ui.panel.open(...)` on session
  routes, so the panel auto-opens when entering a session route and reopens for
  session changes/restarts while active. OpenCode v2.5.1 panel selection is
  client-local in memory (no disk persistence API); manually closing the panel
  leaves it closed on that route until the next session route change or
  toggle. The host owns sizing/focus/fullscreen; narrow terminals keep the
  panel fullscreen.
- **Toggle command/keybinding** — global keymap layer command
  `opencode-project-status.toggle` (palette: **Toggle project status panel**),
  bound to `<leader>d` (unused by host defaults; default leader `ctrl+x`).
  Non-session routes show an info toast instead of opening.
- **Alternative not chosen** — `sidebar.content` is only visible when the
  host's built-in sidebar is shown (fixed 42 columns; in default auto mode the
  host requires a terminal wider than 120 columns and a root session; toggled
  by host `session.sidebar.toggle`/`<leader>b`). The plugin uses the preferred
  panel auto-open and documents this instead of claiming always-visible
  sidebar content; an active panel takes precedence over the sidebar.
- **Content, hierarchy, and theme** — the panel header is
  `Project status · N` (visible project count) in bold accent color, followed
  by a width-matched `─` rule in the theme border color and one blank line.
  Each visible row in board order becomes a glyph-marked project block:
  `✓ Portstamp: idle; main 34c42bc; PR #16` with continuation
  `  merged; verifier PASS; CI green` indented two columns under the name.
  The project name before the first `:` is bold `text.base`; detail is muted
  `text.muted`; the tone glyph is colored and shape-distinct (`✗` error,
  `!` warning, `✓` success, `●` active, `○` neutral). Tones use priority
  error > warning > success > active > neutral from the subject words (with
  blocked/error status escalation and status fallback when the subject is
  neutral; `blockers parked` stays warning). All styling comes from the real
  OpenCode v2.5.1 `context.theme` semantic tokens
  (`hue.accent.200`, `hue.cyan.200`, `text.base`, `text.muted`,
  `text.feedback.{error,warning,success,info}.base`, `border.base`) via
  OpenTUI `box`/`text`/`span`/`b` nodes and `fg`/`style.fg` props, with no
  raw ANSI or hardcoded colors. Missing or partial themes omit colors and keep
  the glyph/bold hierarchy readable in the host default foreground. Rows
  exclude status `deleted`/`archived` (and metadata flags), keep
  pending/active/blocked/custom rows, collapse whitespace/newlines/tabs, and
  word-wrap to panel content width (panel width minus 2 padding, 4-column
  minimum; two columns reserved for glyph/indent) preserving every word and
  never truncating rows with `…`. Width changes re-wrap reactively. One blank
  line separates project blocks. Missing/empty/deleted-only boards show
  `Project status · 0`, the divider, and `No active rows.`; malformed/invalid
  boards show the same header/divider plus `Project status unavailable` and a
  wrapped detail line safely without throwing. No line carries trailing
  spaces.
- **Refresh** — watches the resolved board directory for
  create/change/rename/delete with a debounced refresh plus unref'd poll
  fallback for missing parents; also re-reads on reactive `panel.sessionID`
  changes. Board path resolution is the shared order above; no writes, no
  hardcoded paths, and no change to the server plugin's Chief-session gating.

Real OpenCode TUI loading/rendering is an owner host step and is NOT VERIFIED
in the sandbox; the installed TUI plugin is exercised through a fake TUI host
in `.agents/skills/verify-omp-project-status/features/opencode-project-status-tui.md`.

### Board path and config sample

The OpenCode adapter shares the board path resolution above
(`boardPath` option, `OMP_PROJECT_STATUS_BOARD`, config `boardPath`, default),
so omp and OpenCode read and update the same file. Example
`$XDG_CONFIG_HOME/omp-project-status/config.json` (or
`~/.config/omp-project-status/config.json`):

```json
{
  "boardPath": "~/.local/state/omp-project-status/board.json"
}
```

Omit the file or `boardPath` to use the default path; relative paths resolve
from the config file's directory. Use `OMP_PROJECT_STATUS_BOARD` for an isolated
board during tests.

## State format

```json
{
  "version": 1,
  "updatedAt": "2026-12-20T00:05:00.000Z",
  "nextId": 3,
  "rows": [
    {
      "id": 1,
      "subject": "example: current state",
      "status": "pending",
      "description": "Waiting on review; next step is to merge after checks pass.",
      "owner": "",
      "metadata": { "source": "example" },
      "updatedAt": "2026-12-20T00:02:00.000Z"
    }
  ]
}
```

See `examples/board.example.json` and `examples/pi-todo-session.example.jsonl` for synthetic fixtures. No personal board content belongs in this repo.

## CLI

```sh
node bin/omp-project-status.mjs show [--board <board.json>] [--json]
node bin/omp-project-status.mjs export-pi --session <pi-session.jsonl> [--out <board.json>] [--exclude-deleted]
node bin/omp-project-status.mjs restore-pi [--board <board.json>] --out <pi-session.jsonl> [--cwd <dir>]
```

- `export-pi` reads the Pi session JSONL (synthetic fixtures: `examples/pi-todo-session.example.jsonl` and `examples/pi-todo-session-deleted.example.jsonl`), takes the **latest** entry with `type: "custom"`, `customType: "rpiv-todo-state"`, and writes canonical board JSON. Without `--out` it uses board path resolution above. It is lossless by default; `--exclude-deleted` omits rows whose status is `deleted` while preserving remaining ids and `nextId`.
- `restore-pi` writes a Pi session JSONL (0600) containing a session header and one `rpiv-todo-state` custom entry whose `data.tasks` and `data.nextId` match the board. Pi's own `rpiv-todo` extension is untouched.
- `show` prints the board; `--json` prints canonical JSON.

Exit codes: `0` success, `1` runtime/data error, `2` usage error.

## Pi to omp rollout and rollback

The board migration runbook, including exact commands, is in [docs/rollout.md](docs/rollout.md). The omp Chief pilot swap/rollback package (portability matrix, Chief profile/launcher staging, host apply, AGENTS overlay) is in [docs/chief-pilot.md](docs/chief-pilot.md).

Short version:

```sh
# 1. Backup Pi session, export lossless copy and recommended Chief board (on the host)
cp -p <pi-session.jsonl> <run-dir>/pi-session.raw-backup.jsonl
node bin/omp-project-status.mjs export-pi --session <pi-session.jsonl> --out <run-dir>/board.lossless.json
node bin/omp-project-status.mjs export-pi --session <pi-session.jsonl> --out <board.json> --exclude-deleted

# 2. Inspect and load omp with the extension
node bin/omp-project-status.mjs show --board <board.json>
OMP_PROJECT_STATUS_BOARD=<board.json> omp -e ./src/extension.js

# 3. Roll back: prepare a Pi-loadable session snapshot, then load it in Pi
node bin/omp-project-status.mjs restore-pi --board <board.json> --out <pi-restore-session.jsonl>
pi --session <pi-restore-session.jsonl>
```

Pilot staging scripts (never write to real HOME without an explicit target):

```sh
node pilot/stage-chief-profile.mjs --target-home <home-dir>
pilot/omp-chief --version   # unsandboxed /usr/sbin/omp --profile chief wrapper
```

## Development and verification

```sh
npm test
VERIFY_RUN_ID=<run-id> bash .agents/skills/verify-omp-project-status/scripts/verify.sh all
```

The verification skill drives the real extension inside an isolated `HOME`/`OMP_PROFILE` omp process (offline mock model provider for a real `project_status` tool call, plus RPC mode for `/project-status`), runs the migration round-trip and `--exclude-deleted` on synthetic fixtures, stages the Chief profile/launcher in isolated temp HOME (including real omp profile extension discovery), installs the OpenCode server adapter into temp `HOME`/`XDG_*` and drives the installed plugin through a fake OpenCode V2 host (`drive opencode`), installs the separate TUI panel plugin into its own config plugin directory and drives it through a fake TUI host (`drive opencode-tui`), and captures a rendered terminal proof under `verification/artifacts/<run-id>/`.

## License

MIT
