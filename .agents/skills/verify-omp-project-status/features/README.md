# Features map

| Feature | User-visible surface | Drive command | Detailed doc |
| --- | --- | --- | --- |
| `tool` | omp `project_status` tool (`list`, `upsert`, `delete`) in an isolated profile | `verify.sh drive tool` | `extension-tool.md` |
| `command` | `/project-status` command notify output via RPC | `verify.sh drive command` | `extension-command.md` |
| `migration` | `export-pi`, `show`, `restore-pi` CLI on synthetic Pi fixtures (including `--exclude-deleted`) | `verify.sh drive migration` | `migration-cli.md` |
| `pilot` | Chief profile/launcher staging in temp HOME + real omp profile extension discovery | `verify.sh drive pilot` | `chief-pilot.md` |
| `opencode` | Installed OpenCode V2 server board plugin via fake host (tool, command, gating, install/uninstall) | `verify.sh drive opencode` | `opencode-board.md` |
| `opencode-tui` | Installed OpenCode V2 TUI project-status panel via fake TUI host (session.panel/app slots, keymap toggle, theme-aware header/count/divider, tone glyphs, bold name/muted detail hanging indent, wrapped project blocks with blank separators, filtering, width re-wrap, missing-theme fallback, refresh, install/uninstall) | `verify.sh drive opencode-tui` | `opencode-project-status-tui.md` |
| `visual-proof` | Rendered terminal proof from real logs | `verify.sh drive visual-proof` | `SKILL.md` Evidence section |
| repo gates | Strict evidence checker and pstack ready check | direct commands | `evidence-check.md` |

Run `VERIFY_RUN_ID=<run-id> bash .agents/skills/verify-omp-project-status/scripts/verify.sh all` from the repository root to drive doctor, unit tests, tool, command, migration, pilot, opencode, opencode-tui, visual-proof, and cleanup.
