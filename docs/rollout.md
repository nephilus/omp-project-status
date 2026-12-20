# Pi to omp rollout and rollback

This runbook migrates the Chief standing project status board from Pi's `rpiv-todo` session state to the static `omp-project-status` board file, updates it through the omp extension, and restores it back to Pi for rollback. The broader omp Chief pilot swap package (profile/launcher staging, portability matrix, host rollout) is in [docs/chief-pilot.md](chief-pilot.md).

Pi's existing `rpiv-todo` extension and Pi tooling are untouched. The migration CLI only converts state files.

## State mapping

Pi's `rpiv-todo` stores snapshots as session JSONL entries:

```json
{
  "type": "custom",
  "customType": "rpiv-todo-state",
  "data": {
    "action": "set",
    "params": {},
    "tasks": [
      { "id": 1, "subject": "project: state", "status": "pending", "description": "detail", "owner": "", "metadata": {} }
    ],
    "nextId": 2
  }
}
```

`export-pi` scans the session JSONL in order and selects the last entry that structurally matches a `rpiv-todo-state` snapshot, then validates it. A malformed latest snapshot fails the export with an explicit error instead of falling back to an earlier entry. It maps `data.tasks` to canonical `rows` and keeps `id`, `subject`, `status`, `description`, `owner`, `metadata`, and `nextId`. Row `updatedAt` is set from the snapshot entry timestamp when valid, otherwise export time.

`restore-pi` maps the board back to one `rpiv-todo-state` custom entry (`action: "restore"`, empty `params`, original `nextId`, tasks without board-only timestamps). A session header is included so the output is a standalone Pi session JSONL file.

`export-pi` is lossless by default. Pass `--exclude-deleted` to omit rows whose
status is `deleted` (Pi `rpiv-todo` tombstones) while preserving the remaining
ids and `nextId`; this is the recommended Chief migration export because omp's
board would otherwise display tombstones. Keep a raw backup of the Pi session
and a lossless export alongside the filtered board.

## Rollout

Run these steps on the host, outside any sandbox that blocks Pi state. Do not read or modify a Pi session while Pi is writing to it.

1. Identify the Pi session JSONL that contains the current standing board.

   It is the Pi session file whose latest `rpiv-todo-state` custom entry holds the standing board rows. Use the session file for the relevant Chief session; do not guess a path in this repository's code. Stop or leave the Pi Chief idle so it is not writing the session while you copy it.

2. Keep a raw backup and export the board:

   ```sh
   cp -p <path/to/pi-session.jsonl> <run-dir>/pi-session.raw-backup.jsonl

   # Lossless backup export (includes deleted tombstones)
   node bin/omp-project-status.mjs export-pi \
     --session <path/to/pi-session.jsonl> \
     --out <run-dir>/board.lossless.json

   # Recommended Chief board: drop deleted tombstones, keep ids and nextId
   node bin/omp-project-status.mjs export-pi \
     --session <path/to/pi-session.jsonl> \
     --out ~/.local/state/omp-project-status/board.json \
     --exclude-deleted
   ```

   The command prints `Exported N rows ... (nextId=M)`. It creates the board directory with mode `0700` and writes the JSON atomically with mode `0600`. `--exclude-deleted` omits only `status: "deleted"` rows; default export stays lossless.

3. Inspect the exported board:

   ```sh
   node bin/omp-project-status.mjs show \
     --board ~/.local/state/omp-project-status/board.json
   ```

   Confirm the number of rows, subjects, status lines, descriptions, and `nextId`. The standing board should contain the active pending rows only; if rows remain that you do not want in the standing board, edit them now (or before launch) with the extension tool.

4. Load the omp extension with the board path.

   Either use the documented default path and set the environment variable for the session:

   ```sh
   OMP_PROJECT_STATUS_BOARD="$HOME/.local/state/omp-project-status/board.json" \
     omp -e /path/to/omp-project-status/src/extension.js
   ```

   or write `~/.config/omp-project-status/config.json`:

   ```json
   {
     "boardPath": "~/.local/state/omp-project-status/board.json"
   }
   ```

   Without either, the extension uses `$XDG_STATE_HOME/omp-project-status/board.json` or `~/.local/state/omp-project-status/board.json`.

5. Update the board.

   - Agent tool: `project_status` with `action: "list" | "upsert" | "delete"`.
     - Standing rows use subject format `<project>: <concise current state>` and description for current detail.
     - Upsert an existing row by `id`; omit `id` to create a new row with the next id.
     - New rows default to status `pending`.
   - Human view: `/project-status` in omp shows the readable board.

   The native `todo` tool remains live session tracking and is not shadowed.

## Rollback

Use this when Pi needs to resume from the board as the source of truth. The original Pi session JSONL is never modified by rollout, so it remains available as the fallback.

1. Close the omp board session (and any concurrent writer): stop/dismiss the omp Chief session through Moshi so nothing else writes the board.

2. Backup the current board file before converting:

   ```sh
   cp -p ~/.local/state/omp-project-status/board.json <run-dir>/board.pre-rollback.json
   ```

3. Convert the latest board file to a Pi-loadable session snapshot:

   ```sh
   node bin/omp-project-status.mjs restore-pi \
     --board ~/.local/state/omp-project-status/board.json \
     --out <tmp-dir>/pi-restore-session.jsonl \
     --cwd <original-session-cwd>
   ```

   The output is a standalone session JSONL (mode `0600`) with a session header and one `rpiv-todo-state` custom entry. The CLI verifies the board before writing and refuses malformed board files.

4. Start Pi with the restored session file. Pi 1.10.0's confirmed flag is
   `--session <path|id>`; `--resume`/`-r` opens the session picker:

   ```sh
   pi --session <tmp-dir>/pi-restore-session.jsonl
   ```

   The existing `rpiv-todo` extension reads the `rpiv-todo-state` entry and shows the standing board. No Pi extension changes are required.

5. If the restored board is accepted, later updates can continue in Pi's existing tooling. To retry omp later, export the Pi session again as in Rollout step 2.

Live Pi startup/resume with the restored snapshot was not executed during repo verification; it remains an owner-run host step. See `docs/chief-pilot.md` for the full host rollout/rollback and what must be reversed on the host (Moshi source/session, profile directory, launcher, AGENTS overlay).

The restore CLI is covered by synthetic fixtures and unit/integration tests in this repo. Running the actual host Pi resume against the real `~/.pi` state is an owner-run host step and is not part of sandbox verification.
