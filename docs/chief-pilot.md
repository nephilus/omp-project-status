# omp Chief pilot swap and rollback package

This is the owner-run staging plan for swapping Chief from Pi to an omp pilot
after the autonomous hillclimb completes. Nothing here changes live Pi, omp,
Moshi, or host state by itself. The repo scripts stage into a caller-specified
target only; host apply and live rollout remain owner steps.

## Portability matrix

### SEAMLESS

| Surface | Evidence / behavior |
| --- | --- |
| Shared instructions and skills | omp auto-loads `~/.agents/AGENTS.md` and discovers `~/.agents/skills` (chief-dispatch and the rest) with the same shared files as Pi. |
| Chief state files | `~/.moshi/chief/AGENTS.md`, `HANDOFF.md`, `MEMORY.md`, `chief-ops` state, the readable board file, and Moshi tasks/timers/`chief.json` are host files/daemon state and survive a harness swap. |
| Pi session | The Pi session JSONL is untouched by export, restore preparation, or omp rollout. |
| Board JSON | `project_status` and `/project-status` read/write one readable board file; `export-pi` is lossless by default; `restore-pi` emits a Pi-loadable snapshot. |
| Moshi/herdr process integration | Existing Moshi hooks and herdr state extensions have omp variants in the default omp profile; they are staged into the chief profile at host apply (see below). |

### NEEDS ADAPTER / STAGING

| Surface | Gap | Action |
| --- | --- | --- |
| Pi-specific rules in `~/.agents/AGENTS.md` | Mentions pi-tasks `TaskCreate`/`TaskUpdate`/`TaskList`, rpiv-todo `todo` standing board, and Pi-only `chief-handoff` auto trigger; omp has native `todo`, no pi-tasks/rpiv-todo loader, and no `agent_settled` event. | Append the harness note from `pilot/AGENTS.omp-chief.overlay.md` to `~/.agents/AGENTS.md` at host apply; Pi rules stay intact under Pi. |
| Task tracking | pi-tasks state is session-scoped at `~/Work/.pi/tasks/tasks-<chiefSessionId>.json`; it does not load in omp. | Use omp native `todo` for live session tasks plus Moshi task records for tracked work; drain/close active pi-tasks before swap. |
| Standing board | Current Pi `rpiv-todo` snapshot has pending rows plus `deleted` tombstones; omp `formatBoard` would display tombstones. | Export with `--exclude-deleted` into the board file, keeping a lossless raw export copy (see below). Remaining ids and `nextId` are preserved. |
| `chief-handoff` auto trigger | Pi extension triggers on `agent_settled`; omp has no such event and reads `config.yml` compaction settings. | Separate chief-ops work unit delivers the dual-harness adapter; until installed/verified in the chief profile, do not rely on auto handoff. Profile sets native threshold maintenance and `session_before_compact` replacement is the adapter's job. |
| omp chief profile | Default omp profile is shared with workers and contains worker extras (`mcp.json`, memory backend, worker extensions). | Stage `chief` profile skeleton with `pilot/stage-chief-profile.mjs`: `litellm/deepseek-flash:high`, native compaction threshold `225000`, `keepRecentTokens 20000`, `autoContinue false`, `asyncEnabled false`, `idleEnabled false`, memory `off`, no worker MCP/extensions copied. |
| Chief isolation and authority | `/usr/local/bin/omp` sandboxes calls through nono; workers must stay sandboxed while Chief needs host authority. | Use `pilot/omp-chief` (runs `/usr/sbin/omp --profile chief` with `NONO_NO_PROXY=1`). Wire it only into the Chief launch path, never the worker PATH. |
| Profile extensions | omp auto-discovers `.js`/`.ts` in `<agentDir>/extensions/` (profile agent dir for named profiles). | Host apply symlinks/copies `src/extension.js` (and keeps `board.js` resolvable) into `~/.omp/profiles/chief/agent/extensions/`. Isolated verification proves symlink `omp-project-status.js` discovery with a real `project_status` tool call. Also stage the Moshi/herdr/credgate extensions from the default omp profile at host apply, plus the dual-harness `chief-handoff` when available. |
| MCP/Goalie | Pi has mcp `goalie` over SSH; default omp `mcp.json` has worker servers (hypruse/github/flux). | Merge only the needed Chief MCP entries into the chief profile `mcp.json` at host apply (0600). Do not commit MCP config values, hosts, or personal IDs. |
| Models and provider auth | Named profile isolates auth/models from the default omp profile and Pi. | At host apply, provision `litellm/deepseek-flash` provider definition/auth into the chief profile without printing secrets (`omp --profile chief` login/config or non-secret `models.yml` provider definitions plus omp's own auth store). Verify a real Chief-profile model call. |
| Launcher wiring | Moshi `chief start omp` resolves `omp` through PATH; the default shim sandboxes it. | Host apply proposes a Chief-only bin dir containing `omp` -> `pilot/omp-chief` or an equivalent Moshi omp wrapper/start step, keeping `~/.local/bin` and worker PATH unchanged. Verify `moshi-hook chief start omp` launches the unsandboxed chief profile before appointment. |
| Teardown | `hc kill <pane>` / `hc rm <pane>` remain Moshi host commands. | No port needed; keep documented teardown behavior. |

### NOT PORTABLE / EPHEMERAL

- pi-tasks extension state (`~/Work/.pi/tasks/tasks-<chiefSessionId>.json`) is session-scoped Pi state and the extension does not load in omp. Close/drain active tasks before the swap; no automatic conversion. (Chief observed 1 in-progress hillclimb task; finish/close it first.)
- rpiv-todo extension UI/state is tied to Pi session entries and `pi-tui`; it does not load in omp. The file board replaces lasting standing rows; Pi's original session remains the rollback source.
- Pi-only Omarchy UI extensions (footer/backdrop/web-fetch) do not port; omp built-ins cover the needed tools/UX.
- Live auth secrets, MCP hosts/personal IDs, and session tokens are never committed and are not copied by the repo scripts.

## Board migration command (recommended)

On the host, with omp Chief stopped or idle and Pi not writing the session:

```sh
# Raw backup of the Pi session and a lossless board export
cp -p <pi-session.jsonl> <run-dir>/pi-session.raw-backup.jsonl
node bin/omp-project-status.mjs export-pi \
  --session <pi-session.jsonl> \
  --out <run-dir>/board.lossless.json

# Recommended Chief board: drop deleted tombstones, keep ids and nextId
node bin/omp-project-status.mjs export-pi \
  --session <pi-session.jsonl> \
  --out ~/.local/state/omp-project-status/board.json \
  --exclude-deleted

node bin/omp-project-status.mjs show --board ~/.local/state/omp-project-status/board.json
```

`--exclude-deleted` only omits rows whose status is `deleted`; ids of kept rows
and `nextId` are unchanged. Default export remains lossless.

## Profile and launcher staging

Stage into a new target (nothing defaults to real HOME):

```sh
node pilot/stage-chief-profile.mjs --target-home <home-dir>
# or: node pilot/stage-chief-profile.mjs --profile-dir <agent-dir>
```

Outputs `config.yml` (0600) under `<home-dir>/.omp/profiles/chief/agent`,
backs up a differing existing config as `config.yml.bak-<UTC timestamp>`, and
leaves an identical config untouched. No MCP, models, auth, or worker
extensions are copied.

Why these compaction values: Pi Chief settings mapped to an effective
300k-token budget (1M window, reserve 700k) with a 225k handoff threshold and
20k recent tail. omp takes a fixed `thresholdTokens: 225000` directly; do not
set omp `reserveTokens: 700000` alongside it, because omp's kept-tail cap would
collapse to half the recovery band. Native maintenance owns triggering, and the
dual-harness `chief-handoff` adapter replaces compaction in
`session_before_compact`. `asyncEnabled: false` and `idleEnabled: false` avoid
speculative and idle-threshold compactions below the intended trigger;
`midTurnEnabled` stays true for context safety (mid-turn behavior for Chief is
NOT VERIFIED).

Launcher:

```sh
# Example host apply (Chief-only wrapper; do not put on worker PATH)
install -m 0755 pilot/omp-chief <chief-bin-dir>/omp
# <chief-bin-dir> must precede /usr/local/bin only for the Chief launch,
# e.g. through a Moshi Chief-specific wrapper or start step.
```

`pilot/omp-chief` sets `NONO_NO_PROXY=1` and execs
`/usr/sbin/omp --profile chief` (override only via `OMP_CHIEF_OMP_BIN` for
isolated tests). Never edit `/usr/local/bin/omp`.

Extension staging at host apply (verified pattern in isolated temp HOME):

```sh
mkdir -p ~/.omp/profiles/chief/agent/extensions
ln -s "$PWD/src/extension.js" ~/.omp/profiles/chief/agent/extensions/omp-project-status.js
# plus symlink/copy selected Moshi/herdr/credgate extensions and the
# dual-harness chief-handoff adapter when available
```

## OpenCode Chief board plugin (work unit 2)

Work unit 2 adds an OpenCode V2 board plugin for the same file-backed standing
board used by the omp `project_status` extension. This is board only; a
task-store bridge is a separate later work unit. Nothing here switches Chief,
installs into live `~/.config/opencode`, or touches live Moshi/Chief state.

- Source: `opencode/plugin.js` exports the V2 plugin object
  `{ id: "omp-project-status", async setup(ctx) {} }`, registering tool
  `project_status` (`list`, `upsert`, `delete`) and command `/project-status`.
- Shared implementation: `src/board.js` remains the canonical store and
  `src/board-actions.js` is the shared tool action layer; both
  `src/extension.js` and `opencode/plugin.js` call it.
- Board path matching: same precedence as omp
  (`boardPath` option, `OMP_PROJECT_STATUS_BOARD`, config `boardPath`, default),
  so OpenCode Chief and omp Chief read/write the same JSON file. Sample
  `~/.config/omp-project-status/config.json`: `{ "boardPath": "~/.local/state/omp-project-status/board.json" }`
  (relative paths resolve from the config file's directory; omit for default).
- Chief-session gating: because a global OpenCode plugin loads in every
  session, the adapter reads `$MOSHI_STATE_DIR/chief.json` or
  `~/.local/state/moshi/chief.json` read-only and requires the OpenCode session
  id to match an explicit live Chief session field (`chief.sessionId` and
  supported aliases/top-level fallbacks). Session ids under `ended[]`,
  `nextTask`, or task records do not authorize access. Missing/mismatched
  `chief.json` is a silent no-op and writes no board. `chief.json` is never
  written by this repo.
- Install layout (`opencode/install.mjs`, explicit target only, no default host
  write): `<config>/plugins/omp-project-status.js` plus
  `<config>/lib/omp-project-status/{board-actions.js,board.js}` where `<config>`
  is `$XDG_CONFIG_HOME/opencode` or `<target-home>/.config/opencode`. Install is
  idempotent and refuses to overwrite differing files; uninstall removes only
  matching files and leaves unrelated, omp, and Pi files untouched.

Commands (stage into a temp HOME first; live host apply is owner-run):

```sh
node opencode/install.mjs install --target-home <temp-home>
node opencode/install.mjs uninstall --target-home <temp-home>
```

Verified in isolated temp state: shared store behavior, same tool schema/text/
details, command notify and stdout fallback, board path precedence, atomic
files, gating matching/missing/mismatched `chief.json` plus real-shaped
`ended[]`/`nextTask` denial, install/uninstall
idempotence, and preservation of omp/Pi files, driven through an installed copy
loaded by a fake OpenCode V2 host. NOT VERIFIED: real OpenCode server runtime
loading and real host `~/.config/opencode` apply (sandbox/owner host step);
task-store bridge is deferred to the next unit.

## Proposed AGENTS.md delta

Do not edit live `~/.agents/AGENTS.md` from this repo. The exact overlay block
is in `pilot/AGENTS.omp-chief.overlay.md`; append it to `~/.agents/AGENTS.md`
(backup the file first) during host apply so Pi rules remain valid under Pi
while omp Chief maps to native `todo`, `project_status`, and the dual-harness
handoff.

## Exact host rollout (owner-run, after approval)

1. Finish/close in-progress pi-tasks (hillclimb task) and stop/ensure no writer
   on the Pi board session.
2. Backup: `cp -p` the Pi session JSONL and `HANDOFF.md`/`MEMORY.md`/board
   state into a run directory (0600/0700).
3. Export the board as above (`--exclude-deleted`) and inspect with `show`.
4. Stage the chief profile with `pilot/stage-chief-profile.mjs` into real HOME
   explicitly (`--target-home "$HOME"`).
5. Provision chief-profile provider models/auth, merge goalie MCP only, and
   link the Moshi/herdr/credgate/`omp-project-status` (and later handoff)
   extensions into `~/.omp/profiles/chief/agent/extensions/`. Verify no secrets
   printed or committed.
6. Backup and append the AGENTS overlay block.
7. Install the Chief-only launcher outside worker PATH; verify the Moshi Chief
   launch path uses it (`moshi-hook chief start omp` or equivalent host apply).
8. Verify in the chief profile: `project_status`/`/project-status`, model call,
   host authority (`gh`, `sudo -n` check), herdr/Moshi events, ask card,
   compaction threshold/replacement, teardown. Run a shadow/pilot session
   before appointment; keep Pi Chief available.

## Exact rollback

1. Stop/dismiss the omp Chief pane/session through Moshi (do not kill Pi).
2. Backup the current board JSON:
   `cp -p ~/.local/state/omp-project-status/board.json <run-dir>/board.pre-rollback.json`.
3. Prepare a Pi-loadable snapshot from the board:

   ```sh
   node bin/omp-project-status.mjs restore-pi \
     --board ~/.local/state/omp-project-status/board.json \
     --out <tmp-dir>/pi-restore-session.jsonl \
     --cwd <original-session-cwd>
   ```

4. Start Pi with the restored session file (Pi 1.10.0 confirmed `--session`
   loads a file path; `--resume` is the picker):

   ```sh
   pi --session <tmp-dir>/pi-restore-session.jsonl
   ```

   The existing Pi `rpiv-todo` extension reads the `rpiv-todo-state` entry. The
   original Pi session file was never modified, so it remains available as the
   canonical rollback source if the restored snapshot is not accepted.
5. Reverse host staging as needed: restore `~/.agents/AGENTS.md` from backup,
   remove/restore `~/.omp/profiles/chief/agent`, restore the Chief-only launcher
   path, and start Pi Chief through the normal Moshi chief start so Moshi
   updates `chief.json` source/session to Pi. Keep Pi's `rpiv-todo`/pi-tasks
   state untouched.

## NOT VERIFIED until host apply

- Live host model/auth import into the chief profile (`litellm/deepseek-flash`)
  and real provider call.
- Goalie MCP merge/auth over SSH from the Pi config into the chief profile.
- Moshi `chief start omp` wiring to the Chief-only launcher and unsandboxed
  host authority (`gh`, `sudo -n`) outside nono.
- Applying real host `~/.agents/AGENTS.md` and existing Moshi/herdr
  extension loading in the chief profile (only repo symlink discovery was
  verified).
- Actual Pi startup/resume with the restored snapshot against real `~/.pi`
  state, and real host board export from the live Pi session.
- Dual-harness `chief-handoff` adapter installation/compaction in the profile
  (separate work unit).
- Real OpenCode server runtime loading of the OpenCode board plugin and live
  host apply into `~/.config/opencode` plus live Moshi `chief.json` gating
  (work unit 2 verified the installed layout through a fake OpenCode V2 host
  and unit tests only; no task-store bridge yet).
