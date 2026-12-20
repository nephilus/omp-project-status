# Proposed `~/.agents/AGENTS.md` overlay for the omp Chief pilot

Status: proposal only. Do not apply during repo verification. The host apply
step should append the block below to `~/.agents/AGENTS.md` (or merge it into
the harness note section) so the shared file keeps every Pi rule intact while
telling an omp Chief which rules are harness-specific.

```markdown
## Harness note: Pi vs omp Chief (2026-12-20)

This file is shared by Pi Chief and the omp Chief pilot.

- Under Pi: keep using `TaskCreate`/`TaskUpdate`/`TaskList` (pi-tasks),
  rpiv-todo `todo` for the standing board, and the Pi `chief-handoff` extension.
- Under omp Chief: pi-tasks and rpiv-todo extensions do not load. Use omp
  native `todo` for live session tasks, `project_status` (file board at
  `~/.local/state/omp-project-status/board.json`) for standing project rows,
  and `moshi-hook`/Moshi for task and timer records. Do not call
  `TaskCreate`/`TaskUpdate`/`TaskList` or rpiv-todo `todo` in omp.
- Handoff: until the dual-harness `chief-handoff` adapter is installed in the
  chief profile, use `/chief-handoff` only if the adapter reports ready; never
  rely on Pi's `agent_settled` auto trigger in omp.
- Teardown and host safety rules are unchanged: `hc kill <pane>` and
  `hc rm <pane>` remain Moshi commands; no host mutation without owner approval.
```
