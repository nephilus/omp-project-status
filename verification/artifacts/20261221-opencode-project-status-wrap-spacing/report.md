# OpenCode project-status TUI wrap/spacing report

Run ID: `20261221-opencode-project-status-wrap-spacing`
Date: 2026-12-21
Branch: `fix/opencode-project-status-wrap-spacing` from `origin/main` (`ad6db5a`)
Implementation HEAD: `f02dbe2` (wrap/spacing code, tests, drive/checks, docs)

## Goal and finish condition

Make the live right-pane OpenCode `opencode-project-status` TUI panel more
readable for the owner: word-wrap ongoing project rows instead of truncating
them with an ellipsis, and put a blank line between each project (and between
the `Project status` heading and the list) so projects are visually distinct.
Keep every existing plugin behavior (id, `session.panel`/`app` auto-open,
`<leader>d` toggle, read-only board resolution/watcher/session refresh,
decoupled `install-tui.mjs`, unchanged `omp-project-status` server plugin and
Chief gating, missing/malformed/invalid-config safety, no writes). Ship unit
tests, fake TUI host drive/checks, docs/feature map, report, evidence, and
rendered visual proof on local commits only.

## What changed

- `opencode/tui/status.js`
  - Added `wrapLine(value, maxWidth)`: collapses control characters, tabs, and
    embedded newlines to single spaces, wraps at word boundaries to
    `maxWidth`, splits only an unbreakable token wider than the pane, and
    emits no leading/trailing spaces or lost characters/words.
  - Added `MIN_CONTENT_WIDTH = 4`; `contentWidth` still resolves `width - 2`
    (42 columns -> 40 content columns) and clamps ultra-narrow/invalid widths
    to the sane minimum instead of looping.
  - `statusLines` now wraps row subjects and messages, inserts one blank line
    between project blocks, keeps board order and deleted/archived filtering,
    wraps empty/malformed/invalid-config messages safely, and never leaves
    trailing spaces. `truncateLine` remains for the single-line heading.
- `opencode/tui/plugin.js`: renders `[header, "", ...body]` (one blank line
  between the heading and list, no trailing blank when body is empty) while
  reading panel `width` reactively, so width changes re-wrap live.
- `test/opencode-tui-status.test.js`: added `wrapLine`, long-token fallback,
  exact-multiple token, narrow-width minimum/termination, newline/tab collapse,
  no-trailing-space, malformed-narrow wrap, and all-words-preserved tests;
  updated order/filter/empty/malformed expectations for wrapped blocks.
- `test/opencode-tui-plugin.test.js`: updated panel rendering/render/refresh
  expectations for blank-line spacing; added a long-subject plus unbreakable
  token test proving exact block wrapping at 42 columns, re-wrap without
  content loss at 12/3/80 columns, reactive shrink/expand, board order, single
  blank separators, no consecutive/edge blanks, and no trailing spaces.
- `.agents/skills/verify-omp-project-status/scripts/opencode-tui-drive.mjs`:
  seeds a longer wrapped active row, asserts exact 42-column wrapped blocks
  with blank separators, narrow 12-column re-wrap with no ellipsis/content
  loss, reactive re-widen back to the exact wide output, and logs readable
  `PANEL_RENDER`/`NARROW_RENDER` blocks for visual proof.
- `.agents/skills/verify-omp-project-status/scripts/checks.mjs`: updated
  `opencode-tui.panel.render`, `.width`, `.empty.malformed`, `.refresh`
  assertions and added `opencode-tui.panel.wrap.spacing` for wrapped blocks,
  blank-line spacing, narrow re-wrap, and `REWIDEN_MATCH=true`.
- Docs updated: `README.md`, verification `SKILL.md`,
  `features/README.md`, `features/opencode-project-status-tui.md`;
  `pr-body-draft.md` updated.

## Exact wrapped example

Owner's live-style row at the normal 42-column panel width (40 content
columns), from `wrapLine`/`statusLines`:

```text
Project status

Portstamp: idle; main 34c42bc; PR #16
merged; verifier PASS;
```

Fake TUI host drive render at width 42 (blank lines separated projects):

```text
PANEL_RENDER_BEGIN width=42
Project status

verify-tui: pending row

verify-tui: active row with a longer
subject that wraps cleanly across lines

verify-tui: blocked row
PANEL_RENDER_END
```

Same drive at width 12 (content width 10; rows still wrap, heading truncates):

```text
NARROW_RENDER_BEGIN width=12
Project s…

verify-tui
: pending
row

verify-tui
: active
row with a
longer
subject
that wraps
cleanly
across
lines

verify-tui
: blocked
row
NARROW_RENDER_END
```

Widening the same live panel back to 42 restored the exact wide lines
(`REWIDEN_MATCH=true`).

## Commands and results

| Command | Result |
| --- | --- |
| `npm test` | PASS — 44 tests, 44 passed, 0 failed |
| `env VERIFY_RUN_ID=20261221-opencode-project-status-wrap-spacing bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` | PASS — exit 0, 180 assertions passed, 0 failed, 56 recorded steps, scratch cleaned |
| `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` | PASS — `evidence OK` after artifact commit |
| `git diff --check` | PASS — no whitespace errors |
| `bash ~/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh . --ship` | PASS — `READY (ship mode)` after artifact commit |

## Fake TUI host drive and assertions

`verify/opencode-tui-drive.log` ends `DRIVE_OK` and records:

- `PANEL_TEXT_JSON`: 3 visible rows in board order (deleted/archived omitted),
  blank line after heading and between each project;
- `PANEL_RENDER_BEGIN`/`PANEL_RENDER_END` plus `NARROW_RENDER_BEGIN`/
  `NARROW_RENDER_END` readable blocks;
- `NARROW_MAX=10`, `REWIDEN_MATCH=true`, `OTHER_PANEL_TEXT_JSON=[]`;
- safe missing (`Project status`, blank, `No active rows.`) and malformed
  (`Project status`, blank, `Project status unavailable`, `Board file is
  malformed.`) views;
- reactive watcher refresh and session-route refresh with blank-line spacing.

`verify/assertions.log` contains all 180 PASS assertions, including 17
`opencode-tui.*` assertions and the new `opencode-tui.panel.wrap.spacing` plus
updated render/width/empty/malformed/refresh checks. Existing
tool/command/migration/pilot/OpenCode server/gating/install/uninstall suites
all re-ran green.

`verify/unit-tests.log`: 44 tests, 44 passed, 0 failed (41 before this change).

## Install/uninstall results (temp HOME/XDG)

`verify/opencode-tui-install.log`: created only
`plugins/opencode-project-status/{board.js,status.js,runtime.js,tui.js}` with
`status.js` import rewritten to `./board.js`; seeded server plugin/helper,
unrelated TUI plugin, and Pi/omp sentinels remained.
`verify/opencode-tui-install-idempotent.log`: all four files `unchanged`.
`verify/opencode-tui-uninstall.log` / `-idempotent.log`: own files removed then
`absent`; server/unrelated/Pi/omp sentinels untouched.

## Visual proof

- `visual-proof/verify-drive.png` — 1,375,365 bytes, valid PNG magic
  `89504e470d0a1a0a`; rendered terminal proof from `verify/summary.txt`
  captured 2026-12-21T04:43:02Z with `capture-proof terminal` (500 max lines,
  1180 width, font-size 11). Includes `PANEL_RENDER_BEGIN width=42` and
  `NARROW_RENDER_BEGIN width=12` blocks showing wrapped multi-line projects
  with blank lines between them.
- `visual-proof/index.md` — capture command, timestamp, source text, limits.

## Skipped / NOT VERIFIED

- Live OpenCode TUI window screenshot/renderer layout and live
  `~/.config/opencode` apply: NOT VERIFIED in this sandbox; fake TUI host and
  temp HOME/XDG only. Owner/Chief will capture live proof after merge/install.
- Real OpenCode server runtime still hits the sandbox localhost bind denial
  (`permission denied 127.0.0.1:0`), recorded in
  `verify/opencode-real-runtime-server.log`; unchanged from base.
- `verifier-report.md` was not written by the builder (fresh independent
  verifier pending); no push, PR, or merge performed.
- Shared gitdir was read-only in this sandbox, so commits used worktree-local
  git metadata (`.git-local/`, gitignored) with alternates to the shared object
  store; shared repo, `main`, and `origin/main` were not modified.

## Blockers

None.
