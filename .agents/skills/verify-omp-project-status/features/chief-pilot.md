# Chief pilot staging

`pilot/` contains the no-live-write staging pieces for the omp Chief pilot swap and rollback package documented in `docs/chief-pilot.md`.

## Sub-features

- `pilot.refuse.no-target` — `stage-chief-profile.mjs` with no `--target-home`/`--profile-dir` exits 2 with an explicit refusal; the caller's `HOME` stays empty.
- `pilot.refuse.root` — `--target-home /` exits 1 with a refusal before writing.
- `pilot.step.pilot-stage` — stages `<temp-home>/.omp/profiles/chief/agent/config.yml` (0600) in a 0700 directory, prints `created ...` and `profile_dir=...`; no worker extras (`mcp.json`, `models.yml`, `agent.db`).
- `pilot.step.pilot-stage-backup` — when an existing `config.yml` differs, copies it to `config.yml.bak-<UTC timestamp>` (0600) and atomically replaces the config.
- `pilot.step.pilot-stage-idempotent` — a re-run with identical config prints `unchanged ...` and creates no second backup.
- `pilot.step.pilot-launcher` — `pilot/omp-chief` with a fake binary invoked via `OMP_CHIEF_OMP_BIN` proves `--profile chief` argv and `NONO_NO_PROXY=1`; the real default is `/usr/sbin/omp`.
- `pilot.step.pilot-omp-profile-tool` — real `omp --profile chief` in the temp HOME with a staged copy of `src/extension.js` (and sibling shared board modules) symlinked at `extensions/omp-project-status.js`, `--cwd` set to a scratch directory, and the offline mock provider executes a real `project_status` upsert, proving named-profile extension auto-discovery.

## Driving it

Preconditions: `verify.sh doctor` exit 0. Run `bash .agents/skills/verify-omp-project-status/scripts/verify.sh drive pilot`.

`checks.mjs pilot` asserts refusal exits/messages, untouched HOME, config mode/content (Chief model, compaction mapping `thresholdTokens: 225000`, `keepRecentTokens: 20000`, `autoContinue: false`, async/idle off, `midTurnEnabled: true`, memory off, no `reserveTokens`), backup content, idempotence output, launcher argv/env and default binary, and the board JSON/mock log from the real profile extension run.

## Gotchas

- Only `--target-home`/`--profile-dir` is written; never run staging against real `~/.omp` without an owner-approved host apply step.
- `config.yml` contains no secrets, MCP config, or auth; host apply must stage extension copies/symlinks, provider model/auth config, and MCP `goalie` separately.
- `reserveTokens` in the config would be an omp trap for the Pi reserve/keep mapping; keep the explicit token threshold from the bench mapping instead.
- `pilot/omp-chief` is the unsandboxed Chief launcher wrapper; do not place it on the worker PATH or replace `/usr/local/bin/omp`.
- Real `/usr/sbin/omp` launch and Moshi wiring are host steps and remain NOT VERIFIED until host apply.
- The profile extension test stages exact source copies in `<scratch>/staged/src/` before symlinking into the temp profile so worktree paths and cwd scans do not hang omp under this sandbox; the extension code exercised is the same file content.
