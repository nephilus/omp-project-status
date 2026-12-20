# Pi to omp rollout and rollback

This runbook migrates the Chief standing project status board from Pi's `rpiv-todo` session state to the static `omp-project-status` board file, updates it through the omp extension, and restores it back to Pi for rollback.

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

## Rollout

Run these steps on the host, outside any sandbox that blocks Pi state. Do not read or modify a Pi session while Pi is writing to it.

1. Identify the Pi session JSONL that contains the current standing board.

   It is the Pi session file whose latest `rpiv-todo-state` custom entry holds the standing board rows. Use the session file for the relevant Chief session; do not guess a path in this repository's code.

2. Export the latest snapshot to the canonical board file:

   ```sh
   node bin/omp-project-status.mjs export-pi \
     --session <path/to/pi-session.jsonl> \
     --out ~/.local/state/omp-project-status/board.json
   ```

   The command prints `Exported N rows ... (nextId=M)`. It creates the board directory with mode `0700` and writes the JSON atomically with mode `0600`.

3. Inspect the exported board:

   ```sh
   node bin/omp-project-status.mjs show \
     --board ~/.local/state/omp-project-status/board.json
   ```

   Confirm the number of rows, subjects, status lines, descriptions, and `nextId`. The standing board should be pending rows only; if Pi's snapshot contains rows you do not want in the standing board, remove or edit them now (or before launch) with the extension tool.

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

Use this when Pi needs to resume from the board as the source of truth.

1. Ensure nothing is about to write the board file.

2. Convert the latest board file to a Pi-loadable session snapshot:

   ```sh
   node bin/omp-project-status.mjs restore-pi \
     --board ~/.local/state/omp-project-status/board.json \
     --out <tmp-dir>/pi-restore-session.jsonl \
     --cwd <original-session-cwd>
   ```

   The output is a standalone session JSONL (mode `0600`) with a session header and one `rpiv-todo-state` custom entry. The CLI verifies the board before writing and refuses malformed board files.

3. Close the omp board session (and any concurrent writer).

4. Start Pi with the restored session file using Pi's session resume/load option. On Pi CLI builds that expose `--resume`, for example:

   ```sh
   pi --resume <tmp-dir>/pi-restore-session.jsonl
   ```

   Check `pi --help` for your installed Pi version if the flag differs. The existing `rpiv-todo` extension reads the `rpiv-todo-state` entry and shows the standing board. No Pi extension changes are required.

5. If the restored board is accepted, later updates can continue in Pi's existing tooling. To retry omp later, export the Pi session again as in Rollout step 2.

The restore CLI is covered by synthetic fixtures and unit/integration tests in this repo. Running the actual host Pi resume against the real `~/.pi` state is an owner-run host step and is not part of sandbox verification.
