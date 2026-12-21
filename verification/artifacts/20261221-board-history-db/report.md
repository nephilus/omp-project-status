# Board history SQLite report

Run ID: `20261221-board-history-db`
Date: 2026-12-21
Branch: `feat/board-history-db` from `origin/main` (`465eb0c`)

## Goal and finish condition

Add a rolling SQLite board history at `board-history.db` beside the resolved
`board.json`, auto-maintained to the newest 100 events with Node's built-in
`node:sqlite` (`DatabaseSync`), without changing the board JSON format or read/
write paths and without adding an npm dependency. Every board mutation appends
one history row for the affected row; the database path, schema, pruning, tool
mutation events, and round-trip survival are proven below.

## What changed

- `src/board-history.js` — `boardHistoryPath(boardPath)` resolves
  `dirname(board.json)/board-history.db`; `recordBoardHistory` creates the
  `history` table (`id INTEGER PRIMARY KEY AUTOINCREMENT`, `ts`, `row_id`,
  `event`, `subject`, `description`, `status`, nullable JSON `metadata`), inserts
  each row, and runs the exact prune
  `DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY id DESC LIMIT 100)`
  in the same `BEGIN IMMEDIATE` transaction per insert.
- `src/board-actions.js` — tool upsert create/update and delete call
  `recordBoardHistory` after `writeBoard`; `list` does not.
- `bin/omp-project-status.mjs` — `export-pi` records one `export` row per written
  board row beside the output board; `restore-pi` reads the board and appends
  nothing.
- `test/board-history.test.js` — schema columns, adjacent path and `0600` mode,
  read-only command no-create, tool create/update/delete rows, 120-mutation
  pruning to newest 100, CLI export metadata, restore no-append, and history
  surviving a same-path board round-trip.
- Verify harness: `scripts/verify.sh` stages `src/board-history.js`, runs
  `scripts/history-drive.mjs` for 120 upserts, and dumps SQLite history;
  `scripts/checks.mjs` asserts history in tool, command, migration, and pilot
  drives. Feature docs updated with new `features/board-history.md`.

## Before and after

Before (base `465eb0c`): board mutations wrote only `board.json`; no
`board-history.db`, `history` table, or pruning existed. Adjacent board
directory contained only `board.json`.

After (`d45f820` plus this verification commit): a mutation creates
`board-history.db` in the same directory as the resolved board JSON (for
example scratch `/tmp/verify-omp-project-status-20261221-board-history-db/tool-state/board-history.db`
next to `tool-state/board.json`), appends the affected row snapshot, and prunes
to 100 rows. Read-only surfaces create/append nothing; `board.json` remains
unchanged canonical JSON.

## Commands and results

- `npm test` (run on `feat/board-history-db`) — exit 0, 23 tests passed, 0
  failed (`verify/unit-tests.log`).
- `VERIFY_RUN_ID=20261221-board-history-db bash .agents/skills/verify-omp-project-status/scripts/verify.sh all`
  — exit 0, **106 passed, 0 failed**, scratch cleaned
  (`verify/steps.tsv`, `verify/assertions.log`).
  - tool: 19 passed, 0 failed, including `tool.history.*`
  - command: 5 passed, 0 failed
  - migration: 27 passed, 0 failed
  - pilot: 18 passed, 0 failed
  - visual-proof: 4 passed, 0 failed
- History dump command used by the harness:
  `node scripts/history-drive.mjs <repo-root> <scratch>/history-prune` — 120
  real `createBoardActions().upsert` mutations; JSON summary in
  `verify/history-prune-120.log`.

## Proof

1. **120 mutations -> history count 100, newest retained.**
   `verify/history-prune-120.log`: `mutations: 120`, `count: 100`, `oldest`
   `{ id: 21, row_id: 21, event: "create", subject: "prune: 21" }`, `newest`
   `{ id: 120, row_id: 120, event: "create", subject: "prune: 120" }`.
   `verify/assertions.log` has
   `PASS tool.history.prune.120 120 mutations retain the newest 100 history rows (ids and row ids 21..120)`
   and full 100-row dump in `verify/board-history-prune.json`.
2. **One history row per tool mutation (upsert/update/delete) with correct row
   id and subject.** `verify/board-history-tool.json` has 3 rows:
   - id 1, `row_id: 1`, `event: "create"`, subject
     `verify-project: initial state`, status `pending`, metadata `{}`
   - id 2, `row_id: 1`, `event: "update"`, subject
     `verify-project: blocked state`, status `blocked`
   - id 3, `row_id: 1`, `event: "delete"`, subject
     `verify-project: blocked state`, status `blocked`
   `verify/assertions.log` has
   `PASS tool.history.rows one history row per tool mutation (create/update/delete) with row id 1 and recorded row state`.
   `omp-list` and `/project-status` appended nothing (`command.history.readonly`
   kept the 2 export rows); real omp Chief pilot tool added one `create` row
   (`pilot.history.rows`).
3. **`board-history.db` created next to scratch `board.json`.**
   `verify/assertions.log` has
   `PASS tool.history.db board-history.db beside board.json at /tmp/verify-omp-project-status-20261221-board-history-db/tool-state/board-history.db`.
   Migration `export-pi` history sits beside each exported board
   (`verify/board-history-migration.json`, 2 `export` rows with
   `metadata: {"source":"example"}`; `migration.history.export`,
   `migration.history.roundtrip`, `migration.history.deleted` all PASS).
4. **History survives board round-trips.** Unit test
   `CLI export-pi records history beside board.json and history survives a board round-trip`
   passes: export writes history ids 1-2, `restore-pi` leaves count 2, a tool
   upsert adds id 3, and re-exporting to the same board path keeps ids 1-5 while
   replacing `board.json`.
5. **Visual proof.** `visual-proof/verify-drive.png` rendered from
   `verify/summary.txt` (capture-proof exit 0, PNG 800872 bytes, magic
   `89504e470d0a1a0a`), with `visual-proof/index.md`.

## Decisions and limits

- Event kinds are `create`, `update`, `delete`, and `export`. `delete` records
  the deleted row's last state; `export-pi` appends one `export` row per row it
  writes. Read-only `list`, `/project-status`, `show`, and `restore-pi` append
  nothing because they do not mutate the board.
- SQLite opens per mutation with `busy_timeout = 5000`; it does not lock
  `board.json` writers, which remain single-writer last-write-wins.
- No live `~/.local/state`, `~/.pi`, `~/.omp`, or `~/.config` state was read or
  written; all drives used scratch paths and `--out` paths under `/tmp`.
- Scratch was cleaned by the verify run; committed artifacts hold the JSON
  history dumps, logs, assertions, and PNG proof.
