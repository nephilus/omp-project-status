# Visual proof - 20261221-board-authoring-guidance

- `verify-board-authoring.png` - rendered terminal proof of the omp-only board authoring guidance sample subjects through the real CLI `show` renderer.

  - Capture command: `<owner-home>/.agents/pstack/enforce/capture-proof terminal --input /var/tmp/a-proof/input.txt --out verification/artifacts/20261221-board-authoring-guidance/visual-proof/verify-board-authoring.png --title "omp-project-status board authoring guidance (20261221-board-authoring-guidance)" --max-lines 120 --width 1180 --font-size 11`
  - Captured at: 2026-12-21T14:44:00Z
  - Source text: synthetic sample board (5 rows from the guidance worked examples) rendered with `node bin/omp-project-status.mjs show --board /var/tmp/a-proof/board.json`, showing the `#<id> [<status>] <subject>` row format plus indented description and updated lines, followed by the canonical board JSON.
  - Limits: captured from the CLI `show` output on a synthetic board in a scratch path; not a live host board or an interactive TUI screenshot. No live `~/.local/state/omp-project-status/board.json`, `~/.pi`, or `~/.config` state was read or written.
