# Independent verifier report: board history SQLite

Run ID: `20261221-board-history-db`
Branch: `feat/board-history-db` (base `origin/main` `465eb0c`, builder commits `d45f820`, `6c49f26`)
Verifier: fresh read-only verifier, did not write the change.
Date: 2026-12-21

## Goal and finish condition

Verify independently that board mutations create `board-history.db` beside the
resolved `board.json` using built-in `node:sqlite` with no new npm dependency,
append one history row per board mutation, and deterministically prune to the
newest 100 rows, without changing board JSON or existing read/write paths.

## Verdict

PASS. All checks below were run at `6c49f26` and passed. The only commit added
by the verifier is this report.

## Checklist

1. **Adjacent SQLite database, `node:sqlite`, no npm dependency — PASS.**
   - `src/board-history.js` uses `DatabaseSync` from `node:sqlite`;
     `boardHistoryPath(boardPath)` is `dirname(resolve(boardPath))/board-history.db`.
   - `git diff origin/main..HEAD -- package.json package-lock.json` is empty
     (no dependency change).
   - Independent scratch script: env-resolved board path and relative board
     path both map to adjacent `board-history.db`; modes `db=600`, new parent
     `dir=700`, `board=600`.

2. **One history row per board mutation — PASS.**
   - `project_status` upsert create/update and delete call
     `recordBoardHistory` after `writeBoard` in `src/board-actions.js`;
     `list` and `/project-status` (`showAt`) do not.
   - Independent scratch run: 1 create + 1 update + 1 list + 1 delete produced
     exactly 3 rows, events `["create","update","delete"]`, row_id 1, statuses
     `["pending","blocked","blocked"]`, recorded subjects/descriptions, ISO
     `ts`, JSON metadata.
   - CLI `export-pi` appends one `export` row per written board row with
     metadata preserved; `show`, `restore-pi` append nothing. `restore-pi`
     writes a Pi session JSONL and does not mutate the board, matching
     `features/board-history.md`; verified board file bytes unchanged and no
     history DB created beside the restored JSONL.

3. **Deterministic prune — PASS.**
   - Independent scratch run of 120 `createBoardActions().upsert` mutations
     produced history count 100, retained ids and row_ids 21..120, oldest
     subject `s: 21`, newest `s: 120`; board JSON still held 120 rows.
   - Unit test `120 mutations prune history to the newest 100 rows` passed.
   - Harness `tool.history.prune.120` passed with ids/row ids 21..120.

4. **Board format and read-only surfaces — PASS.**
   - Board JSON remains `{version:1, updatedAt, nextId, rows}`; `npm test`
     covers existing board/CLI/extension/pi-todo behavior (23/23).
   - Scratch run: `list`, `show`, `/project-status` created/appended nothing;
     harness `command.history.readonly` kept exactly the 2 export rows.

5. **Test and repo gates — PASS.**
   - `npm test` — exit 0, 23 tests passed, 0 failed.
   - `VERIFY_RUN_ID=20261221-board-history-db-verifier bash .agents/skills/verify-omp-project-status/scripts/verify.sh all`
     — exit 0, 106 passed, 0 failed (tool 19, command 5, migration 27,
     pilot 18, visual-proof 4), scratch cleaned. Verifier artifacts were
     temporary and removed so the only new repo file is this report.
   - `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict`
     — `evidence OK`, exit 0 (run before this report commit).
   - `~/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh . --ship`
     — `READY: . (ship mode)`, exit 0 (run before this report commit).

6. **Diff scope and evidence — PASS.**
   - `git diff --name-only origin/main..HEAD` lists only intended code/docs/
     verify-harness changes (`src/board-history.js`, `src/board-actions.js`,
     `bin/omp-project-status.mjs`, `test/board-history.test.js`, verify skill
     docs/scripts, `README.md`) plus builder evidence artifacts under
     `verification/artifacts/20261221-board-history-db/`.
   - Builder report at `verification/artifacts/20261221-board-history-db/report.md`
     matches independently reproduced results.

## Commands run

```sh
cd /home/donomarchym/Work/omp-project-status
node --version                      # v26.13.1
npm test                            # 23 passed, 0 failed
node /tmp/verify-history-independent.mjs   # path/read-only/prune/mutation/format checks
node /tmp/verify-cli-history.mjs    # export/show/restore/default-path checks
VERIFY_RUN_ID=20261221-board-history-db-verifier bash .agents/skills/verify-omp-project-status/scripts/verify.sh all
node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict
~/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh . --ship
```

## Notes and limits

- No live `~/.pi`, `~/.omp`, or `~/.config` writes were made; scratch scripts
  used `mkdtemp` under `/tmp` and removed it. The verify harness used a
  temporary run ID under `/tmp` and its repo artifact directory was removed
  after capturing results.
- `restore-pi` intentionally does not append board history because it writes a
  Pi session snapshot, not the board. This matches the feature contract.
- Strict evidence and `--ship` were rerun after committing this report; see
  final HEAD reported by the verifier.
