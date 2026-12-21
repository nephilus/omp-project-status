# Independent verifier report — OpenCode TUI project-status panel styling

Run ID: `20261221-opencode-project-panel-styling` (independent verifier)
Date: 2026-12-21
Branch: `feat/opencode-project-panel-styling`
Worktree: `<owner-home>/.herdr/worktrees/omp-project-status/feat-opencode-project-panel-styling`
Base `origin/main`: `f19d5f3cdcc9374e38b334e3acaa066247fe6dbc`
Verified builder HEAD: `d14071f3ded7f9b498b35452bb1eb4454260beeb` (`7704bf8` style implementation; `d14071f` artifacts/report/visual proof)
Verifier role: fresh independent verifier; builder implementation, tests, docs, installer, evidence, board and host state were not modified; only this report and `verifier-logs/` were added.

Goal: independently verify the owner-requested at-a-glance styling for the OpenCode TUI `opencode-project-status` panel on this branch, including theme-aware hierarchy, robust fallback, real OpenCode v2.5.1/OpenTUI API usage, content/wrapping/width safety, and unchanged prior behavior.

## Verdict

PASS. The finish condition is met. I found no blocking defects or false API claims.

## What I verified

### 1. Diff, implementation, and visual hierarchy

Inspected `git diff origin/main..HEAD` and changed source/tests/docs/evidence:

- Changed implementation is confined to `opencode/tui/status.js` and `opencode/tui/plugin.js` (plus tests, fake-host drive/checks, docs, PR draft, artifacts). `opencode/plugin.js`, `opencode/install.mjs`, `opencode/install-tui.mjs`, `src/`, `bin/`, `pilot/`, `examples/`, `docs/`, `.pstack/`, `enforce/`, `.github/` have no diff vs `origin/main`.
- `resolveThemePalette` resolves the real OpenCode semantic theme shape and returns `undefined` roles for missing tokens; no hardcoded colors or ANSI escapes exist in `status.js`, `plugin.js`, `runtime.js` (independent static scan passed).
- Header is `Project status · N` with visible count in bold accent, width-matched `─` divider in border color, then exactly one blank line. Blocks have a shape-distinct glyph and theme color (`✗` error, `!` warning, `✓` success, `●` active, `○` neutral), bold name before the first colon in `text.base`, muted detail in `text.muted`, two-column hanging continuation indent, exactly one blank line between blocks, no leading/trailing blank beyond header separator, and no trailing spaces.
- Tone priority `error > warning > success > active > neutral` verified on the representative subjects and additional cases: Portstamp success (`✓`), pstack awaits warning (`!`), Reminders active (`●`), Dctlab blockers parked warning (`!`), Injection Sentinel success (`✓`), Chief runtime success (`✓`), blocked/error (`✗`), plain neutral (`○`); blocked/error status escalates; status supplies tone when subject is neutral; glyphs are shape-distinct so tone is not color-only.
- Compactness: at 42 columns the 9-row fixture (with one wrapped 3-line block) occupies 23 lines including header/divider/blanks; an ~11-row board stays compact inside a ~50-line panel.
- Content preservation, whitespace/newline/tab collapse, word boundary wrapping, long-token splitting, no row ellipsis, reactive width changes, narrow widths (42, 24, 18, 12, 8, 5, 3, 0, -1, NaN, 80), re-widening to exact original output, missing/empty/deleted-only/malformed boards, and invalid config all passed independent checks. No content loss, no trailing spaces, no raw ANSI in output.
- Missing, empty, partial, and throwing theme/theme-getter cases produced identical text/glyph/bold hierarchy and no hardcoded color props; partial theme used only the supplied token values. `readPalette` catches `context.theme` getter/property throws.
- `panel.name` mismatch renders nothing; plugin only reads the board (hash, mode, and directory contents unchanged after drive).
- Install/uninstall isolation: fresh temp HOME/XDG TUI install creates only `opencode-project-status/{board.js,runtime.js,status.js,tui.js}` as `0600` files in a `0700` dir, rewrites the status import to `./board.js`, is idempotent, and uninstall removes only its own files and reports `absent` on rerun while server plugin/helper, unrelated TUI plugin, and Pi/omp sentinels survive.

### 2. Real OpenCode v2.5.1 and OpenTUI API verification

Independently inspected the bundled `/usr/lib/opencode/opencode` binary (`sha256 68a16c6e3c1ee6d1872bfdc8d5f42aeedfed863cfff3fc4a69e895678d9e025b`, 274,344,112 bytes) and ran `--version` with isolated temp HOME/XDG: `opencode v2.5.1` (exit 0).

- Theme token paths used by the plugin exist in the binary's theme schema/built-ins: `hue.accent.200`, `hue.cyan.200`, `text.base`, `text.muted`, `text.faint`, `text.feedback.{error,warning,success,info}.base`, `border.base`, `text.action.primary.*`, `background.raised.*`. Literal occurrence counts: `text.base` 256, `text.muted` 391, `text.feedback` 143, `border.base` 24, `hue.accent` 23, `hue.cyan` 6, `hue.interactive` 42.
- `context.theme` is the real resolved theme surface used by built-in plugins: binary contains 54 `context.theme` references and 2 `context.theme.surface` uses (plus built-in `n("span")` with `style:{fg:...}`, `n("text")` with `fg`, `n("b")`, `n("box")`, `wrapMode`, `attributes`, `TextAttributes`). The builder's `surface` claim is accurate.
- Nodes/props used by the plugin (`box` flex/padding/children; `text` `fg`/children; `span` `style:{fg}`/children; `b` children) all have direct built-in binary usage. No unsupported Solid JSX props are emitted; independent probe asserted every node prop is within this supported set. No raw ANSI or hardcoded color literal in source.
- `Plugin.define` is the host identity contract (`function Sd(e){return e}` exported under `Plugin.define`); the plugin default `{id, async setup(ctx)}` matches the host's plugin shape.
- Fallback fake-host probes do not fake `ui.slot`/router/panel/keymap behavior: the plugin calls the documented `ui.slot({append:...})`, reactive `ui.router.current()`, `ui.panel` and `keymap.layer`; drive validates slot placement and route/panel lifecycle.

### 3. Independent commands and results

All verifier logs are under `verification/artifacts/20261221-opencode-project-panel-styling/verifier-logs/`; the builder's artifact directory `verify/` and `visual-proof/` were not modified.

| Command | Result | Log |
| --- | --- | --- |
| `npm test` | PASS, exit 0; 50 tests, 50 passed, 0 failed | `verifier-logs/npm-test.log` |
| `env VERIFY_RUN_ID=20261221-opencode-project-panel-styling-verifier bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` | PASS, exit 0; `assertions.log` 182 PASS / 0 FAIL; `steps.tsv` 57 lines = header + 56 recorded steps; scratch cleaned | `verifier-logs/verify-all.log`, `verifier-logs/verify/` (assertions, steps, logs) |
| Independent installed-plugin fake TUI host probe (fresh temp HOME/XDG; slot/keymap/route/panel, exact styled JSX tree props, tone/glyph/color roles, hanging indent, blank spacing, widths/narrow/re-widen no content loss, missing/partial/throwing theme fallback, other-panel empty, missing/empty/deleted/malformed/invalid-config boards, filtering/order, watcher/session refresh, board read-only hash/mode, install idempotence, uninstall isolation) | PASS, exit 0; `VERIFIER_TUI_PROBE_OK` | `verifier-logs/independent-tui-probe.log` |
| Independent server plugin fresh-install + Chief gating probe (missing/mismatch fail-closed, real-shaped fixture `ended[]`/`nextTask`/task-record session ids denied, live Chief allowed, board modes 0600/0700, uninstall isolation/idempotence) | PASS, exit 0; `SERVER_PROBE_OK` | `verifier-logs/independent-server-gating-probe.log` |
| Bundled binary API probe (`opencode --version`, tokens, nodes/props, topic schema snippets, Plugin.define identity) | PASS, exit 0; version `opencode v2.5.1` | `verifier-logs/opencode-v251-api-probe.log` |
| Builder visual proof PNG/index check | PASS, exit 0; PNG 1,335,841 bytes, magic `89504e470d0a1a0a`, 1216x11056, sha256 `98ace71e42e1c9da495a4d9680e7253cb971c17518e010b821b1e5405aba364a`; index documents capture/limits | `verifier-logs/visual-proof-check.log` |
| `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` | PASS, exit 0, `evidence OK` | `verifier-logs/gates-pre-commit.log` |
| `git diff --check` | PASS, exit 0, no whitespace errors | `verifier-logs/gates-pre-commit.log` |
| `bash ~/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh . --ship` | PASS, exit 0, `READY (ship mode)` | `verifier-logs/gates-pre-commit.log` |
| `node enforce/evidence-check.mjs pr --repo . --body pr-body-draft.md` (and artifact copy) | EXPECTED PENDING exit 1: only `verifier verdict is not pass: pending`; mandatory sections/visual item present | `verifier-logs/pr-body-check.log` |
| Live host/board/config metadata check (stat only; no content read) | Builder worktree/commits were at 12:51+ local; live `~/.config/opencode` 12:47:58, live board 12:48:23, `.pi`/`.omp`/`.moshi` older; no live file mtime after builder worktree creation | `verifier-logs/live-paths-stat.log` |

Independent TUI probe confirmed the exact styled tree at width 42 with theme mapping: header `#82b4fb` bold, divider `#393f4a`, success `#aad482`, warning `#f5a742`, active `#68d0dd`, error `#e8828b`, neutral `#9398a2`, name `#e0e0e1`, detail `#9398a2`; and confirmed no fallback colors for missing/partial theme.

### 4. Install/uninstall isolation and unchanged behavior

- Fresh temp HOME/XDG TUI install/uninstall probe passed; sentinels survived; idempotence reported unchanged/absent; modes `0600`/`0700`.
- Fresh temp HOME/XDG server plugin install/uninstall probe passed; missing/mismatched Chief gating failed closed; real-shaped regression fixture denied `ended[]`/`nextTask`/task-record ids while allowing live Chief; uninstall left unrelated/omp/Pi sentinels untouched.
- Full verify run re-ran all prior omp tool/RPC, migration, pilot, OpenCode server/gating, and TUI suites: all green (182 PASS/0 FAIL).
- Builder did not touch live host/board/config: diff is worktree-only, live path mtimes predate builder worktree/commits, and full suite used temp HOME/XDG throughout.

### 5. Gates, PR draft, and summary-count discrepancy

- Strict commit evidence, `git diff --check`, and `check-repo-ready.sh . --ship` passed on the verified builder HEAD (see pre-commit log); post-report-commit gate recheck is run after this report commit and reported in the handoff.
- Builder visual proof PNG is valid (magic/dimensions/sha256 above); `file(1)` itself failed in this sandbox with `Landlock initialisation failed`, so validity was confirmed via independent Python header/dimension/hash parsing. `visual-proof/index.md` documents capture source, command, time, and headless limits.
- Both `pr-body-draft.md` and the artifact copy contain all mandatory sections (`Finish condition`, `Why`, `What changed`, `Scope`, `Tradeoffs`, `Blast Radius`, `Verification`, `Visual proof`, `Independent verifier`, `Deferrals`) and a resolving local `visual:` item. `evidence-check pr` fails only on the expected `verifier verdict is not pass: pending`. Chief/builder must update the `## Independent verifier` `agent/session` and `verdict` lines to pass before opening the PR; the builder draft's pending state is expected.
- Builder report documents the summary-count discrepancy: `verify/summary.txt` prints `key assertions (178 passed, 0 failed)` because `write_summary` runs before the 4 visual assertions, while `verify/assertions.log` has 182 PASS / 0 FAIL. I independently reproduced the same 178 summary header vs 182 final assertions in my verifier run; `assertions.log` is authoritative and the discrepancy is documented.

## Non-blocking observations

- `file(1)` failed due to sandbox Landlock initialization; PNG magic/size/dimensions/hash and `checks.mjs` visual assertions all passed independently.
- At very narrow widths a project name/colon can wrap across continuation lines, with the colon remaining in the bold name role; all text is preserved and the layout degrades safely.
- Pre-existing (unchanged from `origin/main`): `wrapLine` measures `Array.from` code points rather than terminal display cell width, so wide CJK/emoji subjects could exceed the column budget in a real terminal; this branch did not introduce or change that behavior.
- During verifier probe development, one failed probe iteration inherited the ambient shell environment and read the owner's live board read-only before the probe was pinned to temp HOME/XDG/board; no live writes occurred (live board mtime remained 12:48:23), the temporary log was overwritten, and a grep confirmed no live board content is present in committed verifier logs.

## NOT VERIFIED

- Live OpenCode TUI runtime loading/render of this plugin and a live interactive TUI screenshot/apply are NOT VERIFIED in this sandbox (the fake TUI host and bundled binary API inspection are used; real sandbox `opencode run` still fails at localhost bind as recorded in `verify/opencode-real-runtime.log`). Chief/owner installs and captures live after merge.
- Host Pi resume, live `~/.config/opencode` apply, Moshi `chief.json` live switch wiring, and `/usr/sbin/omp` unsandboxed chief launch remain pre-existing owner-run steps not covered here and unchanged by this branch.
- PR draft's `Independent verifier` lines remain pending and must be updated by Chief/builder before PR submission.

VERDICT PASS
