# Independent verifier report: OpenCode TUI project-status wrap/spacing fix

Run ID: `20261221-opencode-project-status-wrap-spacing` (independent verifier pass)
Date: 2026-12-21
Branch: `fix/opencode-project-status-wrap-spacing`
Base: `origin/main` `ad6db5a59e13601e9da6b232b302b8bd547bc345`
Verified builder HEAD: `3e5e9c7ffe16289e37b70a01f0bd147fe43e7796`
Builder commits verified: `f02dbe2` (code/tests/drive/docs), `3e5e9c7` (report/evidence/visual proof)
Verifier identity: fresh independent verifier agent (not the builder)

## Goal and finish condition

The owner asked for the OpenCode TUI `opencode-project-status` panel to be
more readable: word-wrap each ongoing project row at word boundaries to the
panel content width without ellipsis truncation, and put proper blank-line
breaks between projects and between the `Project status` heading and the list.
The finish condition requires independent proof that rows wrap to panel content
width with all words preserved, blank lines separate every project block and the
heading, width changes re-wrap reactively, narrow/long-token cases are safe,
there are no trailing spaces, board order/filtering/refresh and existing server
plugin/Chief gating/install behavior are unchanged, all builder claims re-run,
and this report ends with a PASS/FAIL verdict.

## PASS/FAIL checklist against finish condition

- PASS: Diff `origin/main..HEAD` is limited to the readability fix, its tests,
  fake-host drive/checks, docs, and verification artifacts. Changed source is
  `opencode/tui/{status.js,plugin.js}`; `src/`, `bin/`, `opencode/plugin.js`,
  `opencode/install.mjs`, `opencode/tui/runtime.js`, `opencode/install-tui.mjs`,
  and `test/opencode-plugin.test.js` are byte-unchanged from `origin/main`.
- PASS: No live host, board, Chief, Pi, Moshi, or `~/.config/opencode` state was
  touched by the builder. Builder evidence uses temp HOME/XDG/scratch paths;
  verifier used new temp HOME/XDG/scratch paths and cleaned them. No
  `/home/` path exists in `src/`, `bin/`, or `opencode/` (doctor check and
  direct grep).
- PASS: `opencode/tui/status.js` adds `wrapLine(value, maxWidth)`: collapses
  control characters, tabs, embedded newlines, and repeated whitespace to
  single spaces; wraps greedily at spaces; only splits a single unbreakable
  token wider than the content width; emits no leading/trailing spaces and
  loses no characters or words. `statusLines` wraps row subjects and messages
  and inserts exactly one blank line between project blocks.
- PASS: `opencode/tui/plugin.js` renders `Project status`, one blank line, then
  wrapped project blocks when body is non-empty, and never a trailing blank
  line. `contentWidth(42)` is 40; heading stays single-line and truncates with
  `…` only at narrow widths. Width is read from reactive `panel.width`, so
  shrinking, ultra-narrow, widening, and returning to 42 re-wrap and restore
  exact output.
- PASS: Independent installed-plugin fake TUI host drive at widths 42, 12, 6,
  3, 80 and back to 42 proves: exact blank spacing, no consecutive/edge blanks,
  no trailing whitespace, body lines never ellipsized, block content and order
  preserved, long unbreakable token split only at content width, deleted and
  archived rows excluded (status and metadata flags, case-insensitive), and
  existing slots/registration still work.
- PASS: Independent targeted drive confirms missing board renders
  `Project status`, blank, `No active rows.`; malformed board renders
  `Project status`, blank, `Project status unavailable`, `Board file is
  malformed.`; narrow wrapping of both messages preserves all text. Watcher file
  refresh and session-route refresh (watcher disabled) both update with blank
  spacing, and board bytes, mtime, and `0400` mode stayed unchanged (read-only).
- PASS: Independent `npm test`: 44 tests, 44 pass, 0 fail.
- PASS: Independent full verification run with verifier run id: exit 0,
  180 assertions passed, 0 failed, 56 steps, scratch cleaned. All existing
  tool, command, migration, pilot, OpenCode server plugin/gating,
  OpenCode TUI, install/uninstall, and visual-proof assertions are green.
- PASS: Independent isolated install/uninstall round trip in fresh temp
  HOME/XDG with server plugin/helper, unrelated TUI plugin, worker note, and
  omp/Pi sentinels: both installers write only their own paths with `0600`
  files in `0700` dirs, are idempotent, and uninstalling either leaves the
  other, foreign files, and sentinels intact. Installed server plugin Chief
  gating independently denies missing/malformed/mismatched and `ended[]`/
  `nextTask` shadow sessions with no board write, and allows the live Chief
  session read-only.
- PASS: Strict commit evidence check passes for `origin/main..HEAD`
  (`evidence OK`); `git diff --check` exits 0; `check-repo-ready.sh . --ship`
  exits 0 with `READY (ship mode)`.
- PASS: Builder visual proof `visual-proof/verify-drive.png` is a valid PNG
  (magic `89504e470d0a1a0a`, 1,375,365 bytes, 1216x10972); `visual-proof/index.md`
  records capture command, timestamp, source text, and limits; `verify/summary.txt`
  contains the `PANEL_RENDER_BEGIN width=42` and `NARROW_RENDER_BEGIN width=12`
  blocks. Builder's committed wrapped example was replayed through the actual
  module and matches exactly:
  `["Project status","","Portstamp: idle; main 34c42bc; PR #16","merged; verifier PASS;"]`.
- PASS: Builder claims about test/assertion/step counts, install/uninstall,
  refresh, filtering, and NOT VERIFIED limits match inspected logs. No blocking
  defect or overstated behavior claim was found; non-blocking notes below.
- PASS: This verifier wrote only `verifier-report.md` and `verifier-logs/`
  under this artifact directory, committed them as a report-only commit with a
  resolvable local `Evidence:` line, did not modify builder files, did not push,
  open a PR, merge, or touch live config.

## Independent commands and results

| Command | Exit | Result / log |
| --- | --- | --- |
| `npm test` | 0 | 44 tests, 44 pass, 0 fail; `verifier-logs/npm-test.log` |
| `env VERIFY_RUN_ID=20261221-opencode-project-status-wrap-spacing-verifier bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` | 0 | 180 PASS, 0 FAIL, 56 steps; stdout `verifier-logs/full-verify.stdout.log`; run logs relocated to `verifier-logs/verify/` (assertions/steps/drive/etc.) |
| Independent installed-plugin fake TUI host drive (temp HOME/XDG, widths 42/12/6/3/80/42, filtering, missing/malformed, watcher/session refresh, read-only board) | 0 | `TARGETED_TUI_OK`; `verifier-logs/targeted-tui.log` |
| Independent install/uninstall isolation + installed server Chief gating probe in fresh temp HOME/XDG | 0 | `SERVER_GATING_OK`, `INSTALL_ISOLATION_OK`; `verifier-logs/install-isolation.log` |
| `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` | 0 | `evidence OK`; `verifier-logs/gates.log` |
| `git diff --check origin/main..HEAD` | 0 | no whitespace errors; `verifier-logs/gates.log` |
| `bash ~/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh . --ship` | 0 | `READY (ship mode)`; `verifier-logs/gates.log` |
| PNG validity + visual index + builder example replay + scope/path checks | 0 | all checks pass; `verifier-logs/gates.log` |
| `node enforce/evidence-check.mjs pr --repo . --body pr-body-draft.md` | 1 | fails only because `## Independent verifier` still says `verdict: pending`; all mandatory sections and `## Visual proof` present and visual resolves; `verifier-logs/gates.log` |

Independent verifier harness breakdown: 180 PASS / 0 FAIL / 56 steps, matching
builder counts; `opencode-tui.*` 17 assertions all pass. Scratch directory and
the temporary `...-verifier` artifact directory were removed; only the
relocated verifier logs under this artifact directory remain.

## Findings

No blocking defects found. The requested readability behavior, content
preservation, reactive width re-wrap, spacing, safety, and regression scope are
independently confirmed.

Non-blocking notes:

- `pr-body-draft.md` (root and artifact copy) still has
  `## Independent verifier` placeholders (`agent/session: pending...`,
  `verdict: pending`), so `enforce/evidence-check.mjs pr` currently exits 1 on
  `verifier verdict is not pass: pending`. The mandatory sections and
  `## Visual proof` item are present and resolve. The verifier did not edit the
  builder draft; the owner/Chief/builder should update the verifier section to
  this PASS report before opening the PR.
- Builder report wording says `contentWidth` "clamps ultra-narrow/invalid
  widths to the sane minimum"; in code/tests invalid widths `0`, negative, and
  `NaN` fall back to default 42 (40 content columns), while positive ultra-narrow
  widths (1-5) clamp to `MIN_CONTENT_WIDTH` 4. Behavior is safe and unit-tested;
  only the report phrasing is loose.
- Wrapping width is measured in Unicode code points (`Array.from`), matching
  the prior `truncateLine` helper. Double-width CJK/emoji display columns could
  exceed terminal columns even though no characters are lost; this is a
  pre-existing width-measurement limit, not a regression, and is outside this
  readability fix.
- At panel widths below 6, the 4-column minimum content width can exceed the
  nominal `width - 2` inner width; this is an explicitly documented tradeoff so
  ultra-narrow panes terminate readably instead of looping. Normal panel widths
  (12 and above) use `width - 2` exactly.
- Full verification stdout references the original temporary
  `...-verifier/verify/...` paths because logs were relocated into
  `verifier-logs/verify/` to keep verifier artifacts under this work-unit
  directory; the personal home prefix was redacted to `<owner-home>`.

## NOT VERIFIED

- Live OpenCode TUI window rendering, panel layout, and screenshot of the
  installed `opencode-project-status` panel: NOT VERIFIED in this sandbox (fake
  TUI host plus isolated temp HOME/XDG only). Expected NOT VERIFIED; Chief will
  perform live install/verify after merge.
- Live `~/.config/opencode` install/apply and real OpenCode server/TUI runtime
  loading: NOT VERIFIED here (unchanged sandbox localhost bind limitation for
  the real server runtime; fake-host and temp-target install/uninstall only).
  Expected NOT VERIFIED; Chief will live install/verify after merge.
- Host Pi resume and real Chief/Moshi live wiring remain owner host steps and
  are NOT VERIFIED, unchanged from base.

VERDICT PASS
