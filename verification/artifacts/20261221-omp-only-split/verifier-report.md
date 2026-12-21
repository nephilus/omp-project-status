# Independent verifier report — omp-project-status PR #8

Goal: independently verify that `nephilus/omp-project-status` PR #8 (`feat/omp-only-split`) makes the repo omp-only without changing omp/Pi behavior, and that the guidance doc, evidence, and visual proofs are present and valid.

- Verified HEAD: `827eb9eb667a928e0f99c89e55fc117d0612c20c` (`feat/omp-only-split`)
- Base: `origin/main` `47e76b6e96820400bd4f68203c2ee9cda836f3f3` (`47e76b6`)
- Worktree: `/var/tmp/omp-verify` on local branch `verify/omp-only-split`
- Verifier independence: fresh verifier, did not author the change.

## Checklist results

1. **Diff matches report and OpenCode code/scripts/tests removed — PASS**
   - Command: `git diff origin/main..HEAD --stat` — 96 files changed, 1196 insertions(+), 6284 deletions(-). Removed paths match `verification/artifacts/20261221-omp-only-split/report.md`: `opencode/` (`plugin.js`, `install.mjs`, `install-tui.mjs`, `tui/{plugin.js,status.js,runtime.js}`), `test/opencode-{install,plugin,tui-install,tui-plugin,tui-status}.test.js`, verify features `opencode-board.md` + `opencode-project-status-tui.md`, verify scripts `opencode-drive.mjs` + `opencode-tui-drive.mjs`, `examples/chief-state-regression.example.json`; modified `verify.sh`, `checks.mjs`, `SKILL.md`, `features/README.md`, `package.json` (`opencode` removed from `files`), `README.md`, `docs/chief-pilot.md`; added `docs/board-authoring-guidance.md` and the two artifact directories.
   - Command: `grep -rni "opencode" --exclude-dir=.git --exclude-dir=verification .` — only doc pointers remain (`.agents/skills/verify-omp-project-status/SKILL.md` lines 10 and 104, `README.md` line 3, `docs/chief-pilot.md` lines 113–119 and 195–197 telling readers OpenCode work moved to `nephilus/opencode-project-status`) plus pre-existing untouched `pr-body-draft.md` (unrelated prior panel-styling draft, unchanged vs `origin/main`). No OpenCode imports, scripts, features, tests, or package entries remain.

2. **omp/Pi source unchanged — PASS**
   - Commands: `git diff --quiet origin/main..HEAD -- src/extension.js`, and same for `src/board.js`, `src/board-actions.js`, `src/pi-todo.js`, `bin/omp-project-status.mjs` — all exit 0 (byte-identical).

3. **Unit tests — PASS**
   - Command: `npm test` — exit 0; `tests 20`, `pass 20`, `fail 0`.

4. **Verify harness — PASS**
   - Command: `VERIFY_RUN_ID=20261221-verify-omp-split bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` — exit 0; final `ASSERTIONS: 95 passed, 0 failed`; scratch cleaned. Breakdown: doctor/unit-tests included, tool 15, command 4, migration 24, pilot 17, visual-proof 4. New run artifacts were generated under the untracked run dir and removed after capture so only this report is committed.

5. **Strict commit evidence — PASS**
   - Command: `node enforce/evidence-check.mjs commits --repo . --range origin/main..HEAD --strict` — exit 0, `evidence OK`.

6. **Repo readiness — PASS**
   - Commands: `~/.agents/skills/chief-dispatch/scripts/check-repo-ready.sh /var/tmp/omp-verify` — exit 0, `READY`; and with `--ship` — exit 0, `READY` (`ship branch: verify/omp-only-split`, strict commit evidence resolves, committed verification artifacts exist).

7. **Guidance doc, provenance, visual proofs, PR body — PASS for local items; GitHub PR body NOT VERIFIED**
   - `docs/board-authoring-guidance.md` is accurate for omp/Pi: board JSON fields, `project_status` actions/upsert semantics, `subject` contract, status table, worked/bad examples, and `#<id> [<status>] <subject>` rendering by `/project-status`, tool `list`, and CLI `show`. No OpenCode panel/glyph/theme guidance remains; the only glyph mention is the general subject rule forbidding display glyphs in board subjects.
   - `verification/artifacts/20261221-board-authoring-guidance/report.md` includes a `## Provenance` section documenting that the prior herdr worktree `~/.herdr/worktrees/omp-project-status/docs-board-authoring-guidance` was unreadable in the nono sandbox and that the Chief copied the uncommitted doc/logs to `/var/tmp/board-guidance-copy/` for commit.
   - Visual proofs valid: `verification/artifacts/20261221-omp-only-split/visual-proof/verify-drive.png` (652,562 bytes, PNG magic `89504e470d0a1a0a`) and `verification/artifacts/20261221-board-authoring-guidance/visual-proof/verify-board-authoring.png` (102,855 bytes, PNG magic `89504e470d0a1a0a`); both ≤ 2 MB and each has `index.md`.
   - `gh pr view 8 --repo nephilus/omp-project-status --json body,headRefOid,baseRefName,title` failed with `HTTP 401: Requires authentication` (nono sandbox). Could not inspect PR #8 body or confirm its template sections/`## Visual proof` `visual:` line. Local committed reports and commit message contain `visual:` evidence lines (`verification/artifacts/20261221-omp-only-split/visual-proof/verify-drive.png`, `verification/artifacts/20261221-board-authoring-guidance/visual-proof/verify-board-authoring.png`) and the PR template exists, but the live PR body itself is NOT VERIFIED.

## NOT VERIFIED

- GitHub PR #8 body contents and template sections (including live `## Visual proof` `visual:` line) due to `gh` HTTP 401 in this sandbox.
- Live host OpenCode/Pi/omp state, remote push, and CI/PR check status (out of scope for this local verification).

VERDICT: PASS
