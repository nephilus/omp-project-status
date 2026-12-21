# Board history (SQLite)

Every board mutation records the affected row in `board-history.db`, a SQLite
database created beside the resolved board JSON file (same directory, for
example `<state>/board.json` and `<state>/board-history.db`). It uses Node's
built-in `node:sqlite` (`DatabaseSync`, Node 22+) with no npm dependency. The
board JSON format and read/write paths are unchanged.

## Sub-features

- `history.path` — `boardHistoryPath(boardPath)` is always
  `dirname(resolve(boardPath))/board-history.db`; a missing parent directory is
  created `0700` and the database file is `0600`.
- `history.schema` — table `history` has columns `id INTEGER PRIMARY KEY
  AUTOINCREMENT`, `ts TEXT`, `row_id INTEGER`, `event TEXT`, `subject TEXT`,
  `description TEXT`, `status TEXT`, and `metadata TEXT` (JSON object text).
- `history.events` — `create` and `update` come from the `project_status` tool's
  upsert path (`board-actions.js`), `delete` records the deleted row's last
  state, and `export` comes from CLI `export-pi` (one row per written board row).
  Each row records the mutation timestamp, row id, event kind, subject,
  description, status, and JSON metadata.
- `history.prune` — each insert and the exact delete
  `DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY id DESC LIMIT 100)`
  run in one SQLite transaction, so the table keeps at most the newest 100 rows.
- `history.readonly` — reads do not append or create history: `project_status`
  `list`, `/project-status`, CLI `show`, and `restore-pi` (which writes a Pi
  session JSONL, not the board).

## How to get to it (user POV)

A user of the board does not call the database directly. After an agent calls
`project_status` upsert/delete or after `omp-project-status export-pi`, the
adjacent `board-history.db` contains one row per affected board row. Read it
with any SQLite client or `node:sqlite`:

```sh
node -e 'const {DatabaseSync}=require("node:sqlite");const db=new DatabaseSync(process.argv[1]);console.table(db.prepare("SELECT id, ts, row_id, event, subject, status FROM history ORDER BY id DESC LIMIT 10").all());db.close()' <state>/board-history.db
```

## Driving it

Verified across the existing features; no separate drive command is needed.

- `verify.sh drive tool` runs real omp `project_status` upsert, list, update,
  and delete against `<scratch>/tool-state/board.json`, then runs
  `scripts/history-drive.mjs` to perform 120 upserts against
  `<scratch>/history-prune/board.json`. `checks.mjs tool` asserts:
  - `tool.history.db` — `board-history.db` exists beside the scratch
    `board.json`;
  - `tool.history.rows` — 3 history rows with events `create`, `update`,
    `delete`, row id 1, recorded subjects/statuses/descriptions, ISO `ts`, and
    JSON metadata (list did not append);
  - `tool.history.prune.120` — after 120 mutations count is 100 and retained
    ids and row ids are 21..120 (`prune: 21` oldest, `prune: 120` newest).
- `verify.sh drive command` exports the fixture to the command board (creating
  its history) and sends `/project-status` over RPC; `checks.mjs command`
  asserts `command.history.readonly` keeps exactly the 2 export rows.
- `verify.sh drive migration` runs `export-pi`, `show`, `restore-pi`, and
  re-export on both Pi fixtures; `checks.mjs migration` asserts
  `migration.history.export` (2 rows, metadata preserved),
  `migration.history.roundtrip` (original history intact and re-export board
  has its own history), and `migration.history.deleted` (lossless 4 rows,
  `--exclude-deleted` 2 rows).
- `verify.sh drive pilot` exercises the real omp Chief profile extension tool
  call; `checks.mjs pilot` asserts `pilot.history.rows` has the single create.

Unit tests in `test/board-history.test.js` cover the schema columns, adjacent
database path, read-only command not creating history, tool `create`/`update`/
`delete` rows, 120-mutation pruning to the newest 100, `export-pi` history
metadata, `restore-pi` not appending, and history surviving a CLI board
round-trip on the same path.

## Gotchas

- History lives beside whichever board path resolved for that process:
  `--board`, `OMP_PROJECT_STATUS_BOARD`, config `boardPath`, or the default
  state path. Tests and verify drives always use scratch paths, never live
  `~/.local/state` or `~/.pi`.
- `export-pi` writes the whole board and appends one `export` row per exported
  row; an export with zero rows writes no history database.
- History is additive: pruning never touches `board.json`, and rewriting the
  board (for example re-exporting a Pi session to the same path) keeps prior
  history rows up to the 100-row cap.
- SQLite is opened per mutation with a bounded busy timeout; it is not a lock
  against concurrent writers of `board.json` (the board remains single-writer
  last-write-wins).
