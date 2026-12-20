# Visual proof - 20261220-omp-project-status-bootstrap

- `verify-drive.png` - rendered terminal proof of the real verification outputs.

  - Capture command: `<owner-home>/.agents/pstack/enforce/capture-proof terminal --input <owner-home>/Work/omp-project-status/verification/artifacts/20261220-omp-project-status-bootstrap/verify/summary.txt --out <owner-home>/Work/omp-project-status/verification/artifacts/20261220-omp-project-status-bootstrap/visual-proof/verify-drive.png --title "omp-project-status verification (20261220-omp-project-status-bootstrap)" --max-lines 320 --width 1180 --font-size 11`
  - Captured at: 2026-12-20T11:04:02Z
  - Source text: `verify/summary.txt`, assembled from the actual logs in `verify/` (omp print-mode extension tool calls, canonical board JSON, RPC `/project-status` output, migration CLI output, isolated profile layout).
  - Limits: headless print/RPC/CLI outputs rendered to a terminal-style PNG; not an interactive TUI screenshot. Host Pi resume against real `~/.pi` state was not run.
