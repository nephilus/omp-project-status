# Extension command (`/project-status`)

`/project-status` is registered by the extension and shows the readable board via `ctx.ui.notify(text, "info")`. It works without a model call and without modifying the board or appending board history.

## Sub-features

- `command.registered` — the command name `project-status` is known to omp's RPC command list/command handling.
- `command.notify.output` — notify text contains `Project status board (2 rows)`, both fixture rows (`#1 [pending] example: current state`, `#2 [pending] other: queued`), and `Board: <board-path>`.
- `command.prompt.result` — the RPC prompt completes with a `prompt_result` event.

## How to get to it (user POV)

In an interactive omp session with the extension loaded, type `/project-status`. The current board renders as an info notification. The same handler runs headlessly in RPC mode when a prompt containing `/project-status` is sent.

## Driving it

Preconditions: `verify.sh doctor` exit 0. Run `bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive command`.

The driver first exports the synthetic Pi fixture:

```sh
node bin/omp-project-status.mjs export-pi \
  --session examples/pi-todo-session.example.jsonl \
  --out <scratch>/state/command-board.json
```

Then `scripts/rpc-drive.mjs` spawns (with staged extension/mock copies and
`cwd=<scratch>/command-cwd`):

```sh
"$OMP_BIN" --mode rpc --profile omp-project-status-verify-command --no-session \
  -e <scratch>/staged/src/extension.js \
  -e <scratch>/staged/mock-model.mjs \
  --model mock/mock-model
```

with `HOME=<scratch>/command-home`, `OMP_PROJECT_STATUS_BOARD=<scratch>/command-state/command-board.json`, `OMP_BIN=<runnable omp>`, and after 250 ms writes `{"type":"prompt","message":"/project-status"}`. It records stdout lines to `verify/rpc-output.log`, stderr to `verify/rpc-stderr.log`, and stops after `prompt_result` (or 25 s timeout).

`checks.mjs command` asserts `rpc-command` step exit 0, `project-status` appears in RPC output, notify text contains the rendered board and both rows, `prompt_result` is present, and the export-created `board-history.db` still has exactly its 2 export rows (the read-only command did not append).

## Gotchas

- The mock model provider is loaded so the RPC process never needs a real provider key or network access; `/project-status` is handled locally by omp's command handler and does not call the model.
- `rpc-drive.mjs` writes the prompt after a short startup delay; if omp changes RPC framing, inspect `verify/rpc-output.log` and `verify/rpc-stderr.log` first.
- `rpc-drive.mjs` uses `OMP_BIN` when set (verify.sh passes a runnable omp binary) and `VERIFY_RPC_CWD` points at a scratch directory to avoid worktree scan hangs.
- `ctx.ui.notify` is the observable surface in RPC mode (`notify` event). Interactive terminal rendering is not part of this headless drive; see the skill's "Does not cover".
