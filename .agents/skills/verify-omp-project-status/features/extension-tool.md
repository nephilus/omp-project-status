# Extension tool (`project_status`)

An omp agent calls the extension tool `project_status` to list, upsert, or delete rows on the static board JSON file. Each executed row change is persisted atomically with readable JSON, file mode `0600`, and a `0700` parent when the state directory is created. The native `todo` tool is not registered, shadowed, or modified.

## Sub-features

- `tool.list` — returns readable board text (`Project status board (N rows)`, board path, row lines) plus structured details (`boardPath`, `rows`, `count`, `updatedAt`, `nextId`).
- `tool.upsert.create` — creates row id 1 with default status `pending`, provided subject/description/owner, metadata `{}`, ISO `updatedAt`, `nextId=2`, and prints `Created row.` plus the formatted row.
- `tool.upsert.update` — updates row by `id`, preserves `owner` and `metadata`, sets new subject/status/description and a new `updatedAt`, and prints `Updated row.`.
- `tool.delete` — deletes an existing row, keeps `nextId`, and prints `Deleted row.` plus remaining count.
- `tool.history` — create/update/delete each append one row to `board-history.db` beside the board JSON (event `create`/`update`/`delete`, affected row id and row state, ISO `ts`, JSON metadata); `list` appends nothing. See `board-history.md`.
- `tool.validation` — missing subject on create, invalid id, unknown action, and deleting a missing row reject with explicit errors.

## How to get to it (user POV)

Start omp with the extension loaded (for example `OMP_PROJECT_STATUS_BOARD=<board.json> omp -e ./src/extension.js`). Ask the agent to update the standing board; the agent calls `project_status` with `action: "upsert"`, `"list"`, or `"delete"`. In print mode (`omp -p ...`) the final assistant text shows the tool result; in interactive omp the tool result renders in the transcript.

## Driving it

Preconditions: `verify.sh doctor` exit 0. Run `bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive tool`.

The driver creates `<scratch>/tool-home`, `<scratch>/state`, and sets:

```sh
HOME=<scratch>/tool-home
OMP_PROFILE=omp-project-status-verify-tool
OMP_PROJECT_STATUS_BOARD=<scratch>/state/board.json
MOCK_LOG=<scratch>/mock-provider.log
MOCK_TOOL_NAME=project_status
MOCK_TOOL_ARGS='{"action":"...", ...}'
```

The driver stages exact copies of `src/extension.js`, `src/board.js`,
`src/board-actions.js`, `src/board-history.js`, and `scripts/mock-model.mjs`
into `<scratch>/staged/` and runs omp with `--cwd <scratch>/tool-cwd` (a scratch
directory), resolving a runnable omp binary via `OMP_BIN` detection rather than
a broken first PATH entry or a worktree project scan hang. Each real omp
process runs:

```sh
"$OMP_BIN" --cwd <scratch>/tool-cwd --no-session --no-extensions \
  -e <scratch>/staged/src/extension.js \
  -e <scratch>/staged/mock-model.mjs \
  --model mock/mock-model \
  -p "exercise project_status"
```

The mock provider receives the user message, emits a `toolCall` with `MOCK_TOOL_ARGS`, omp executes the registered `project_status` tool, and the second provider call receives the `toolResult`. The final assistant text is `TOOL_RESULT:\n<actual extension text>\nMOCK_DONE`, captured in `verify/omp-*.log`. The driver copies the live board JSON after upsert, update, and delete into `verify/board-after-*.json`.

`checks.mjs tool` asserts:

- all four omp steps exit 0;
- stdout contains `Created row.`, `Updated row.`, `Deleted row.`, the row summaries, and `MOCK_DONE`;
- `mock-provider.log` contains a `toolResult` with the extension text (proving the tool actually ran inside omp);
- board snapshots match expected rows/status/description/owner/nextId and preserve `owner` on update;
- board file mode is `0600`, parent mode `0700`, and the isolated profile exists under `<scratch>/tool-home/.omp/profiles/omp-project-status-verify-tool`;
- `board-history.db` exists beside the scratch board with one history row per tool mutation (create/update/delete, row id 1, recorded state), and a 120-upsert scratch run retains the newest 100 history ids/row ids.

## Gotchas

- The mock provider is registered with omp's two-argument `pi.registerProvider("mock", { api, models, streamSimple })` form; the one-argument object form failed in the installed omp build.
- The provider imports `createAssistantMessageEventStream` from `@oh-my-pi/pi-ai/compat`, resolved by the omp runtime when the extension is loaded.
- `--no-extensions` disables discovery but still keeps explicit `--extension` paths; isolated `HOME` + `OMP_PROFILE` keep all profile/session state inside scratch.
- The extension resolves `OMP_PROJECT_STATUS_BOARD` per tool call; tests use explicit board paths, not the real user default path.
- Do not run this against `~/.local/state/omp-project-status/board.json`; the driver always points at scratch.
- In this worker environment the first `omp` on PATH can be a denied symlink and a worktree path/cwd can hang omp full startup; `OMP_BIN` detection picks a runnable binary (`/usr/local/bin/omp` or `/usr/sbin/omp`) and scratch staging keeps the drive isolated and portable.
