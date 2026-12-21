# OpenCode project-status TUI panel styling report

Run ID: `20261221-opencode-project-panel-styling`
Date: 2026-12-21
Branch: `feat/opencode-project-panel-styling` from `origin/main` (`f19d5f3`)
Implementation commit: `7704bf8` (theme-aware styling, tests, drive/checks, docs)

## Goal and finish condition

The owner saw the live right-pane OpenCode `opencode-project-status` panel
after the wrap/spacing fix and said it was plain, asking for more readable
at-a-glance hierarchy. Add tasteful, theme-aware visual hierarchy using the
real OpenCode v2.5.1 TUI theme and OpenTUI elements: bold accent header with
visible project count, subtle theme-colored divider, shape-distinct tone
glyphs with theme colors, emphasized project names, readable muted detail
with hanging indent and word wrapping, blank lines between project blocks,
and safe fallback when theme tokens are missing or partial. Keep every
existing plugin/slot/toggle/board-resolution/watcher/session-refresh/install
behavior intact. Ship unit tests, fake TUI host drive/checks, docs, report,
PR draft, visual proof, and local commit evidence only.

## What changed

- `opencode/tui/status.js`
  - Added `TONE_GLYPHS` (`✗` error, `!` warning, `✓` success, `●` active,
    `○` neutral), `deriveTone(subject, status)`, `parseProjectSubject`,
    `resolveThemePalette(theme)`, `buildPanelModel(snapshot, width)`, and
    hanging-indent structured line segments (glyph/name/detail roles).
  - Tone priority is error > warning > success > active > neutral. Error
    matches fail/failed/failing/error/blocked/red; warning matches
    warn/pending/await/open/deferred/parked/follow-up/not verified/not met/
    blocker(s); success matches pass/passed/merged/green/verified/live/done/
    closed; active matches running/working/building/verifier/in progress/
    active/scheduled/queued/started. Word boundaries keep `blockers parked`
    warning, not error. The subject is the primary source; a blocked/error
    row status escalates to error and status supplies a tone when the subject
    is neutral.
  - `buildPanelModel` produces header `Project status · N` (visible row
    count), a width-matched `─` divider, and row blocks with two-column
    hanging indent (two columns reserved for glyph/indent). Wrapping still
    uses `wrapLine`, preserves every subject word/colon, splits only an
    unbreakable token wider than the pane, and never truncates rows with `…`.
  - `resolveThemePalette` resolves the real OpenCode semantic theme shape and
    common nested/alias truths into header/divider/name/detail/tone roles.
    Missing/partial themes yield `undefined` colors (host default foreground)
    rather than hardcoded colors.
  - `statusLines` now derives plain body lines from the model (glyph/indent
    included); `buildPanelModel` supplies the header/labels the plugin uses.
- `opencode/tui/plugin.js`
  - Renders real OpenTUI `box`/`text`/`span`/`b` nodes: `text` with `fg` and
    bold `b` children, `span` with `style: { fg }`, glyph/name as bold spans,
    muted detail spans, divider text with theme border color, and blank text
    nodes. No raw ANSI escape codes and no hardcoded colors.
  - Reads `context.theme` safely per render through `resolveThemePalette`
    with try/catch fallback; same slot registration, auto-open, `<leader>d`
    toggle, watcher/session refresh, and panel width reactivity retained.
- `test/opencode-tui-status.test.js`: updated wrapped block expectations and
  added tone priority/real-board subject tests, parser tests, structured
  model/role/hanging-indent tests, and full/missing/partial theme tests.
- `test/opencode-tui-plugin.test.js`: updated panel render/width/refresh
  expectations for header count/divider/glyphs/hanging indent; added real JSX
  tree styling assertions for theme colors, bold header/name, glyph spans,
  detail spans, divider, and missing/partial theme fallback without colors.
- `.agents/skills/verify-omp-project-status/scripts/opencode-tui-drive.mjs`:
  fake TUI host now carries a real-shaped `context.theme` semantic token
  object; seeds representative real-board subjects plus pending/active/
  blocked/neutral rows and deleted/archived rows; asserts exact styled render,
  theme-resolved JSX props, glyph/color mapping, hanging indent, blank
  spacing, narrow re-wrap/content preservation, reactive re-widen, missing
  theme fallback (no hardcoded colors), missing/malformed boards, refresh,
  and logs readable styled output/style facts for visual proof.
- `.agents/skills/verify-omp-project-status/scripts/checks.mjs`: updated and
  added `opencode-tui.panel.style` and `opencode-tui.panel.theme.fallback`
  checks plus updated render/wrap/width/empty/malformed/refresh assertions.
- `.agents/skills/verify-omp-project-status/scripts/verify.sh`: summary puts
  the TUI drive section before later logs so the visual PNG shows complete
  styled output; visual-proof index description updated.
- Updated `README.md`, verification `SKILL.md`, `features/README.md`,
  `features/opencode-project-status-tui.md`, and root `pr-body-draft.md`.

## Exact styled layout at 42 columns (40 content columns)

Fake TUI host drive output at width 42 from `verify/opencode-tui-drive.log`
(header is bold accent, divider is theme border color, glyphs use tone colors,
names are bold `text.base`, details are muted `text.muted`, continuation lines
are two-column hanging indents under the name):

```text
Project status · 9
────────────────────────────────────────

✓ Portstamp: idle; main 34c42bc; PR #16
  merged; verifier PASS; CI green

! pstack-setup: awaits approval

● Reminders: active

! Dctlab: blockers parked

✓ Injection Sentinel: PASS/merged/green

✓ Chief runtime: merged+live

● verify-tui: active row with a longer
  subject that wraps cleanly across
  lines

✗ verify-tui: blocked row

○ plain: subject
```

Style mapping verified on the real JSX tree props using the real-shaped
fixture theme (`#82b4fb` accent, `#393f4a` border, `#e0e0e1` base,
`#9398a2` muted, `#aad482` success, `#f5a742` warning, `#68d0dd` active,
`#e8828b` error):

| Role | Node/props | Theme token |
| --- | --- | --- |
| Header | `text.fg` + `b` child | `hue.accent.200` (fallbacks `hue.accent.400`/`hue.interactive.200`/`text.action.primary.focused`/`text.accent`/`accent`) |
| Divider | `text.fg` `─` x content width | `border.base` (fallback `border`/`text.faint`/`text.muted`) |
| Tone glyph | `span.style.fg` + `b` child | `text.feedback.{error,warning,success}.base`, `hue.cyan.200`/`text.feedback.info.base` for active, `text.muted` for neutral |
| Project name | `span.style.fg` + `b` child | `text.base` |
| Detail | `span.style.fg` | `text.muted` |

At narrow width 12 (10 content columns) the header truncates safely as
`Project s…`, the divider is 10 `─` characters, every body row re-wraps with
the same two-column prefix (`✓ ` / `  `), max line width is 10, no body line
ends in `…`, and stripping the two-column prefix from each line preserves every
subject byte (`REWIDEN_MATCH=true` restores the exact wide output).

## Real OpenCode v2.5.1 API and theme findings

- Version confirmed in isolated temp HOME/XDG (no live config read/write):
  `/usr/lib/opencode/opencode --version` prints `opencode v2.5.1`.
- Inspected the bundled `/usr/lib/opencode/opencode` binary (274 MB Bun
  standalone; embedded JS chunks read with targeted byte-range extraction)
  and built-in TUI plugin usage. Real built-in plugins access
  `context.theme` tokens directly: `text.base`, `text.muted`, `text.faint`,
  `text.action.primary.disabled`/`focused`, `text.feedback.{error,warning,
  success,info}.base`, `background.base`, `background.raised.{base,high}`,
  `surface`. The theme builder also defines semantic `border.base`,
  `text.action.primary.*`, `hue` scales (`hue.accent`, `hue.interactive`,
  `hue.cyan`, etc.), and `@dialog` surfaces.
- OpenTUI primitives used by built-ins and supported by `@opentui/core` /
  `@opentui/solid`: `box` (flexDirection, flexGrow, flexShrink, minWidth,
  gap, paddingLeft/Right, border/backgroundColor), `text` (`fg`, `bg`,
  `attributes`, `wrapMode`, `truncate`, `flexShrink`), `span`
  (`style: { fg, attributes }`), `b` (bold text node primitive), and
  `TextNodeRenderable`/`StyledText`/`TextAttributes` (BOLD=1, DIM=2). The
  plugin uses `text`/`span`/`b` with `fg`/`style.fg` and does not emit raw
  ANSI escape sequences.
- Robust probe design: `resolveThemePalette` checks semantic tokens first,
  then common nested containers (`tokens`, `colors`, `theme`) and hue-scale
  aliases (`hue.accent.200`, `hue.cyan.200`, `hue.interactive.200`,
  `text.action.primary.focused`, `accent`, etc.), accepting only non-empty
  color strings and catching property/getter errors. Missing or partial theme
  yields no color props at all (fake-host fallback verified with
  `MISSING_THEME_COLORS_JSON=[]`), so the host default foreground stays
  readable and bold/glyph hierarchy remains intact. No token values or bright
  fallback colors are hardcoded.

## Commands and results

| Command | Result |
| --- | --- |
| `npm test` | PASS — 50 tests, 50 passed, 0 failed |
| `env VERIFY_RUN_ID=20261221-opencode-project-panel-styling bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` | PASS — exit 0, `assertions.log` 182 PASS / 0 FAIL, 56 recorded steps, scratch cleaned (summary's key-assertion header is written before the 4 visual checks, so it prints 178 passed / 0 failed; final log has 182) |
| `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` | PASS — `evidence OK` (commit `7704bf8`; final artifact commit re-checked after commit) |
| `git diff --check` | PASS — no whitespace errors |
| `bash ~/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh . --ship` | PASS — `READY (ship mode)` after final artifact commit |

## Fake TUI host drive and assertions

`verify/opencode-tui-drive.log` ends `DRIVE_OK` and records the exact styled
render, `PANEL_STYLE_JSON`, `STYLE_THEME`, `STYLE_ROLES`, narrow render,
missing-theme fallback, missing/malformed boards, and refresh outputs.
`verify/assertions.log` contains all 182 PASS assertions (0 FAIL), including 20
`opencode-tui.*` assertions and the new `opencode-tui.panel.style` /
`opencode-tui.panel.theme.fallback` checks. The summary's key-assertion
header is emitted before the 4 visual checks and therefore shows 178 passed /
0 failed; the final `assertions.log` is authoritative at 182. Existing tool/command/migration/
pilot/OpenCode server/gating/install/uninstall suites all re-ran green.

## Install/uninstall results (temp HOME/XDG)

`verify/opencode-tui-install.log`: created only
`plugins/opencode-project-status/{board.js,status.js,runtime.js,tui.js}` with
`status.js` import rewritten to `./board.js`; seeded server plugin/helper,
unrelated TUI plugin, and Pi/omp sentinels remained. Install idempotence
reported all four files `unchanged`. Uninstall removed only its own files then
reported `absent` on rerun; server/unrelated/Pi/omp sentinels stayed untouched.

## Visual proof

- `visual-proof/verify-drive.png` — 1,335,841 bytes, valid PNG magic from
  `capture-proof terminal` over `verify/summary.txt` (TUI drive section moved
  before later logs so the full styled render, style facts, narrow re-wrap,
  missing-theme fallback, and assertions appear inside the 500-line capture).
- `visual-proof/index.md` — capture command, timestamp, source description,
  and limits.

## Skipped / NOT VERIFIED

- Live OpenCode TUI runtime loading/rendering of this plugin and a live TUI
  screenshot are NOT VERIFIED in this sandbox; owner/Chief will install and
  capture live after merge. The fake TUI host drive uses real slot/keymap/
  router/panel/keymap API shapes and real-shaped theme tokens in temp HOME/XDG.
- Live `~/.config/opencode`, live board/chief state, `~/.pi`, `~/.moshi`, host
  config, timers, and other repos were not read or modified. No push, PR, or
  merge was performed. Fresh independent verifier report is left to the
  verifier (builder did not write `verifier-report.md`).
