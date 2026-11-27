# AZET Harness

`azet` — a terminal coding agent. Type `azet` in any folder and it starts.

```sh
curl -fsSL https://raw.githubusercontent.com/azet-llc/azet-harness/main/install.sh | sh
```

```sh
azet                         # the terminal UI
azet -p "fix the failing test"   # one task, no UI
azet --resume                # pick up the last session
```

The first run needs no key: it takes a free trial credit from AZET AI. Add credit at https://api.azet.io/#credits.

## How it is built

```
azet (bin/azet.mjs)          launcher: key, model catalog, profile overlay
  └─ AZET terminal UI         our build of dsh-TUI (MIT), AZET wordmark, no first-run wizard
       └─ DeepSeek Harness    agent engine (MIT): plugin composition, tools, sandbox,
                              compaction, durable sessions, sub-agents, MCP
            └─ AZET AI API    OpenAI-compatible endpoint, default model deepseek-v4.1-flash
```

- **Engine**: [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), pinned to a validated release (`0.2.1-rc.5`).
- **Terminal UI**: an AZET build of [dsh-TUI](https://github.com/ccch1mneyyy/dsh-TUI). It can also run the Codex and Claude Code kernels (`/codex`, `/claude`).
- **Models**: the live AZET AI catalog (DeepSeek, Qwen, GLM, Kimi, AZET's own) is written into a profile overlay on every start; offline, the last copy is used.
- **Privacy**: the DeepSeek session-log upload row is disabled and harness telemetry is off. Everything lives in `~/.config/azet/harness`; nothing is written to `~/.dsh` or `~/.dsh-tui`.

This repository publishes the launcher and the structure. The AZET terminal UI build ships as a download with each release.

## Credits

DeepSeek Harness (MIT, DeepSeek), dsh-TUI (MIT, its authors). See `NOTICE`.

© 2026 AZET LLC.
