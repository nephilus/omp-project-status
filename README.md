# omp-project-status

A small omp extension and migration CLI for a static, file-backed project status board. The OpenCode V2 board plugin and TUI panel live in the separate [nephilus/opencode-project-status](https://github.com/nephilus/opencode-project-status) repository.

- No daemon, no server, no shared-state service: one readable JSON file on disk, plus an adjacent SQLite rolling history (`board-history.db`).
- Agent tool `project_status` (`list`, `upsert`, `delete`) with readable row output.
- TUI command `/project-status` for viewing the board.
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

## Board history

Every board mutation also appends one row to `board-history.db` beside the
resolved board JSON (for example `~/.local/state/omp-project-status/board-history.db`
next to `board.json`). It uses Node's built-in `node:sqlite` (`DatabaseSync`,
Node 22+) with no npm dependency. Table `history` stores `id`, `ts`, `row_id`,
`event` (`create`, `update`, `delete`, or `export`), `subject`, `description`,
`status`, and `metadata` as JSON text. Each insert and a deterministic prune to
the newest 100 rows run in one transaction, so the file stays bounded. Reads
(`list`, `show`, `/project-status`, `restore-pi`) do not append history and the
board JSON format is unchanged.

## Extension surface

Tool `project_status`:

| `action` | Required fields | Result |
| --- | --- | --- |
| `list` | — | Readable board text plus structured details (`boardPath`, `rows`, `count`, `updatedAt`, `nextId`) |
| `upsert` | `subject` when creating | Updates row `id` or creates a row with the next id; defaults new `status` to `pending`; preserves `owner` and `metadata` on update |
| `delete` | `id` | Deletes an existing row |

Row fields: `id` (positive integer), `subject` (status line such as `project-name: concise current state`), `status`, `description` (current detail), `owner`, `metadata` (preserved from Pi migration), `updatedAt` (ISO timestamp).

Command `/project-status` shows the same readable board text via `ctx.ui.notify(text, "info")`.

## Board authoring guidance

How to write and update standing board rows (subject format, status
conventions, worked examples, and how omp renders the board) is in
[docs/board-authoring-guidance.md](docs/board-authoring-guidance.md). Use
`project_status` or the Pi migration CLI; never hand-edit the board JSON from a
worker.

## Board config sample

The omp extension and CLI share the board path resolution above
(`boardPath` option, `OMP_PROJECT_STATUS_BOARD`, config `boardPath`, default).
Example `$XDG_CONFIG_HOME/omp-project-status/config.json` (or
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

The verification skill drives the real extension inside an isolated `HOME`/`OMP_PROFILE` omp process (offline mock model provider for a real `project_status` tool call, plus RPC mode for `/project-status`), runs the migration round-trip and `--exclude-deleted` on synthetic fixtures, stages the Chief profile/launcher in isolated temp HOME (including real omp profile extension discovery), and captures a rendered terminal proof under `verification/artifacts/<run-id>/`.

## License

MIT
