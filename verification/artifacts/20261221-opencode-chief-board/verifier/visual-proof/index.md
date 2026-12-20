# Visual proof - 20261221-opencode-chief-board-verifier

- `verify-drive.png` - rendered terminal proof of the real verification outputs.

  - Capture command: `<owner-home>/.agents/pstack/enforce/capture-proof terminal --input <owner-home>/.herdr/worktrees/omp-project-status/feat-opencode-chief-board/verification/artifacts/20261221-opencode-chief-board-verifier/verify/summary.txt --out <owner-home>/.herdr/worktrees/omp-project-status/feat-opencode-chief-board/verification/artifacts/20261221-opencode-chief-board-verifier/visual-proof/verify-drive.png --title "omp-project-status verification (20261221-opencode-chief-board-verifier)" --max-lines 430 --width 1180 --font-size 11`
  - Captured at: 2026-12-20T21:09:23Z
  - Source text: `verify/summary.txt`, assembled from the actual logs in `verify/` (omp print-mode extension tool calls, canonical board JSON, RPC `/project-status` output, migration CLI output including `--exclude-deleted`, isolated Chief profile staging/launcher checks, real omp profile extension discovery in temp HOME, and the installed OpenCode board plugin exercised through a fake OpenCode V2 host in temp HOME).
  - Limits: headless print/RPC/CLI/fake-host outputs rendered to a terminal-style PNG; not an interactive TUI screenshot. Host Pi resume, real HOME apply, and Moshi launch wiring were not run. The isolated real OpenCode runtime attempt hit the sandbox localhost bind denial recorded in `verify/opencode-real-runtime-server.log`; live OpenCode server loading remains NOT VERIFIED.
