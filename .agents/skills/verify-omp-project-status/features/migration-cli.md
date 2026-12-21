# Pi migration CLI

`bin/omp-project-status.mjs` converts the latest Pi `rpiv-todo-state` snapshot from a session JSONL to canonical board JSON (`export-pi`), prints the board (`show`), and writes board JSON back as a standalone Pi-loadable session JSONL (`restore-pi`). Pi's own extension/store format is never modified in place.

## Sub-features

- `migration.export` — scans the synthetic fixture, ignores unrelated entries, chooses the latest `rpiv-todo-state`, writes board JSON (0600 in a new 0700 directory), preserves tasks/metadata/`nextId`, prints `Exported 2 rows ... (nextId=3)`. Default export is lossless.
- `migration.deleted-lossless` — default `export-pi` on `examples/pi-todo-session-deleted.example.jsonl` keeps both `deleted` tombstones (4 rows, `nextId=18`).
- `migration.deleted-export` — `export-pi --exclude-deleted` drops rows with status `deleted`, keeps remaining ids `[1, 2]` and `nextId=18`, prints `Exported 2 rows ... (nextId=18)`.
- `migration.deleted-show` — `show` lists only the two live rows; no tombstone rows.
- `migration.deleted-restore` / `migration.deleted-reexport` — `restore-pi` emits only the kept rows with `nextId=18`, and re-export matches.
- `migration.show` — prints `Project status board (2 rows)` with both rows and `Board: <path>`; `--json` prints canonical JSON.
- `migration.restore` — writes two-line Pi session JSONL: session header (`type:"session"`, `version:3`, `id`, `timestamp`, `cwd`) and one custom entry (`customType:"rpiv-todo-state"`, `data.action:"restore"`, `params:{}`, `tasks`, `nextId`), mode `0600`.
- `migration.reexport` — extracting the restored session yields the same rows and `nextId` (row `updatedAt` naturally reflects the new session snapshot timestamp).
- `migration.no-snapshot` — an input session with no `rpiv-todo-state` entry exits 1 with `No rpiv-todo-state snapshot found in Pi session`.
- `migration.usage` — missing required flags and unknown options exit 2 with usage text.
- `migration.history` — `export-pi` appends one `export` history row per written board row to `board-history.db` beside the output board (metadata preserved as JSON); `show` and `restore-pi` read the board and append nothing; show/re-export history stays beside each board path.

## How to get to it (user POV)

On the host after rollout/rollback decisions:

```sh
node bin/omp-project-status.mjs export-pi --session <pi-session.jsonl> --out <run-dir>/board.lossless.json
node bin/omp-project-status.mjs export-pi --session <pi-session.jsonl> --out <board.json> --exclude-deleted
node bin/omp-project-status.mjs show --board <board.json>
node bin/omp-project-status.mjs restore-pi --board <board.json> --out <pi-restore-session.jsonl> --cwd <session-cwd>
```

Then load the board with the omp extension, or load the restored session in Pi with `pi --session <pi-restore-session.jsonl>`. See `docs/rollout.md` and `docs/chief-pilot.md`.

## Driving it

Preconditions: `verify.sh doctor` exit 0. Run `bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive migration`.

Workflow:

1. `export-pi --session examples/pi-todo-session.example.jsonl --out <scratch>/migration/mig-state/board.json` -> `verify/migration-export.log`
2. `show --board ...` -> `verify/migration-show.log`
3. `restore-pi --board ... --out <scratch>/migration/pi-restored.jsonl --cwd /tmp/verify-cwd` -> `verify/migration-restore.log`
4. `export-pi --session <scratch>/migration/pi-restored.jsonl --out <scratch>/migration/mig-state2/board.json` -> `verify/migration-reexport.log`
5. `export-pi --session <scratch>/migration/no-snapshot.jsonl --out ...` -> expected exit 1 in `verify/migration-no-snapshot.log`
6. Deleted-row fixture: lossless export, `--exclude-deleted` export, `show`, `restore-pi`, filtered re-export -> `verify/migration-deleted-*.log`

`checks.mjs migration` asserts step exit codes, output summaries, exported board shape (version 1, nextId 3, 2 rows, metadata `{source:"example"}`, owner `team`), modes `0600`/`0700`, restored session header/custom entry/tasks/nextId, `0600` restored file, re-export equality ignoring `updatedAt`, the deleted-row lossless/filtered shapes, the empty-session error message, and SQLite history rows beside the exported boards (2 export rows with metadata, re-export history with original preserved, 4 lossless / 2 filtered deleted-fixture rows). Unit tests in `test/pi-todo.test.js` and `test/cli.test.js` cover duplicate ids, malformed JSON, missing fields, `--exclude-deleted`, `--json`, env board path resolution, and usage exit 2.

## Gotchas

- The fixtures are synthetic (`examples/pi-todo-session.example.jsonl`, `examples/pi-todo-session-deleted.example.jsonl`); the first contains an older snapshot, a newer snapshot, and an unrelated custom entry, and the second adds pending rows plus `deleted` tombstones; the latest valid `rpiv-todo-state` must win.
- `--exclude-deleted` drops only rows whose status is `deleted`; ids and `nextId` are preserved so future Pi/omp rows keep the same id space.
- `restore-pi` intentionally emits a new standalone session, not an in-place edit of an existing Pi session. Do not append while Pi is active.
- Row `updatedAt` is not stored in Pi tasks; re-export sets it from the restored entry timestamp, so round-trip assertions compare rows without `updatedAt`.
- `nextId` is preserved when valid but never lowered below `max(task.id)+1`.
- Host execution against real `~/.pi` state is not performed by the sandbox; the CLI only reads files you pass with `--session`/`--board`.
