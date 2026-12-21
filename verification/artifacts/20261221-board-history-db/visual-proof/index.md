# Visual proof - 20261221-board-history-db

- `verify-drive.png` - rendered terminal proof of the real verification outputs.

  - Capture command: `<owner-home>/.agents/pstack/enforce/capture-proof terminal --input <owner-home>/Work/omp-project-status/verification/artifacts/20261221-board-history-db/verify/summary.txt --out <owner-home>/Work/omp-project-status/verification/artifacts/20261221-board-history-db/visual-proof/verify-drive.png --title "omp-project-status verification (20261221-board-history-db)" --max-lines 500 --width 1180 --font-size 11`
  - Captured at: 2026-12-21T09:36:43Z
  - Source text: `verify/summary.txt`, assembled from the actual logs in `verify/` (omp print-mode extension tool calls, canonical board JSON, RPC `/project-status` output, migration CLI output including `--exclude-deleted`, isolated Chief profile staging/launcher checks, and real omp profile extension discovery in temp HOME).
  - Limits: headless print/RPC/CLI outputs rendered to a terminal-style PNG with at most 500 wrapped lines; not an interactive TUI screenshot. Host Pi resume, real HOME apply, and Moshi launch wiring were not run.
