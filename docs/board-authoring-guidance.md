# Standing board authoring guidance

The standing project status board is the small file-backed list shown by
`/project-status` and the CLI `show` command, and updated through the omp
`project_status` tool. This guide is the source of truth for writing and
updating rows so omp and Pi stay consistent.

## What the board is

- One readable JSON board with rows carrying `id`, `subject`, `status`, optional
  `description`, `owner`, `metadata`, and `updatedAt`. Path resolution is in the
  [README](../README.md#board-path-resolution).
- The board holds standing project rows only: one pending row per standing
  project plus the `Reminders` row, updated in place as state changes. It is not
  a work queue, live task list, history, or log. Use the harness's native `todo`
  for live work-unit tracking.
- `subject` is the row headline rendered by `/project-status` and `show`;
  `description` carries the current detail and handoff context.
- Never write display glyphs or styling yourself. The board is plain JSON and
  plain text.
- Update rows in place at launch, handoff, merged/landed, verifier result, timer
  ticks, and daily cleanup. Delete stale, duplicate, or completed rows with
  `delete`; do not leave a second row for the same project.

## How to update per harness

Never hand-edit the board JSON from a worker. Use the tool or export path below.

- **omp Chief** — call the `project_status` tool with `action: "list"`,
  `"upsert"`, or `"delete"`; run `/project-status` to view the readable board.
  The extension must be loaded in the Chief profile.
- **Pi Chief** — `rpiv-todo` `todo` remains the standing board source. Keep the
  file board synced for omp by exporting the latest `rpiv-todo-state` snapshot
  from the Pi session on the host
  (`node bin/omp-project-status.mjs export-pi --session <pi-session.jsonl>
  --out <board.json> --exclude-deleted`; see [rollout.md](rollout.md)).
- **After landing a merged PR** — Chief runs `chief-ops record-land`, which
  updates the board row and ledger. Do not hand-edit the board JSON instead.

`project_status` fields are `action` (`list`/`upsert`/`delete`), optional `id`,
`subject`, `status`, `description`, and `owner`. An `upsert` with an existing
`id` updates only the supplied fields and preserves `owner`/`metadata`. An
`upsert` without `id` creates a row with the next id and default status
`pending`. `delete` requires `id`.

Example in-place update after listing rows and finding the row id:

```json
{ "action": "upsert", "id": 1, "subject": "Portstamp: merged; verifier PASS; CI green", "description": "PR #16 merged on main 34c42bc; verifier PASS; CI green." }
```

That changes the row's subject and description while keeping the id, owner,
metadata, and other rows intact.

## Subject contract

Format: `Project: concise current state`.

- Plain text only. No `#<id>` prefix, no typed glyphs, no ANSI, no Markdown, no
  emoji, no control characters, tabs, or newlines.
- Write only the current state. No logs, histories, dates, or filler; keep
  longer detail in `description` or the ledger/handoff.
- Keep subjects short, roughly 80 characters or less, so rows scan cleanly in
  the board view.
- The project name before the first `:` names the project; the detail after the
  colon is the current state. Without a non-empty `Name: detail` pair, the whole
  subject is the headline.
- Keep `description` current for tooling and handoff.

## Status conventions

Use a short lowercase status token; new rows default to `pending`.

| Status | Meaning |
| --- | --- |
| `pending` | Waiting on review, owner, or another dependency |
| `active` | In progress, verifier running, or build underway |
| `blocked` | Blocked on a real error or missing dependency |
| `done` | Merged, landed, or otherwise closed |
| `deleted` | Tombstone from Pi export; dropped with `--exclude-deleted` |

Other statuses are allowed as non-empty strings, but `deleted` and `archived`
rows are tombstones for migration/filtering and should not remain on the active
standing board.

## Worked examples

| Subject | Status | Why |
| --- | --- | --- |
| `Portstamp: merged; verifier PASS; CI green` | `done` | Current success state, concise |
| `pstack-setup: host install awaits owner approval` | `pending` | Current pending state |
| `Reminders: active` | `active` | Current active state |
| `Example: deploy blocked on missing token` | `blocked` | Real blocker |
| `Example: waiting for review` | `pending` | Current pending state |

### Bad vs good subjects

| Bad subject | Good subject | Why |
| --- | --- | --- |
| `#3 Portstamp: ✓ 2026-12-20 merged, then reopened, logs in description...` | `Portstamp: merged; verifier PASS; CI green` | No id prefix, typed glyph, date, or history; concise current state |
| `pstack-setup: pending owner approval (was blocked, install failed last week)` | `pstack-setup: host install awaits owner approval` | Current state only; no stale history |
| `Reminders: running timer list; 3 fired yesterday; see log` | `Reminders: active` | Drops history; keeps the current active state |
| `Dctlab: blockers parked since Monday, no action needed` | `Dctlab: blockers parked` | Current state only |

## How omp renders the board

`/project-status`, the `project_status` `list` action, and
`node bin/omp-project-status.mjs show` render the same readable text:

- header `Project status board (N rows)` (singular `1 row`), with an optional
  ` - updated <timestamp>`, then `Board: <path>`, then one line per row in board
  order;
- each row is `#<id> [<status>] <subject>` with its `description` indented on
  the following line when present;
- an empty board shows `Project status board (0 rows)`, `Board: <path>`, and
  `No rows.`.

The board is read-only from `/project-status` and never written by that view.
The CLI `show --json` prints the canonical JSON board.
