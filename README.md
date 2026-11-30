# AZET Harness

`azet` — a terminal coding agent. Type `azet` in any folder and it starts.

```sh
curl -fsSL https://raw.githubusercontent.com/azet-llc/azet-harness/main/install.sh | sh
```

```sh
azet                         # the terminal UI
azet -p "fix the failing test"   # one task, no UI
azet --resume                # pick up the last session
azet acp                     # ACP on stdio: what AZET Desktop chats run
```

Permissions, the same words as azet 0.9 (Pi): it runs without asking by default.

```sh
azet --ask          # or AZET_PERMISSION=guard: writes stay in the folder, the rest asks first
azet --sandbox      # or AZET_SANDBOX=1: same sandbox
azet --read-only    # or AZET_PERMISSION=read-only: reads and searches only
```

In the UI, `/permission` or Shift+Tab switches the mode and the choice is remembered.

```sh
azet --model kimi-k3 -p "..."                                   # another AZET AI model
ANTHROPIC_API_KEY=... azet --provider anthropic --model claude-haiku-4-5   # your own key, another company
```

Other companies' models, as in Pi: when a key is already in the environment (`ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `XAI_API_KEY`, `OPENROUTER_API_KEY`, `GROQ_API_KEY`, `MISTRAL_API_KEY`, `ZAI_API_KEY`, `MOONSHOT_API_KEY`), that company is a tab in `/model` next to AZET AI and you can switch mid-session. A Claude or ChatGPT subscription runs through its own program: `/claude` and `/codex` in the UI. Keys kept in the vault file (`~/.secrets/master.env`, or the file `AZET_KEYS_FILE` names) count too; `AZET_NO_VAULT=1` turns that off.

- `~/.config/azet/policy.json` — `{"allow": ["git push origin main"], "deny": ["rm -rf /"]}`, as in azet 0.9. Deny blocks in every mode, and each part of `a && b` is checked.
- Memory: the `memory` tool saves, forgets and searches lasting facts. About you: `~/.config/azet/harness/AGENTS.md` (every folder). About one folder: `AGENTS.local.md` there. Keys and passwords are refused.
- Your own files, as in Pi, in `~/.config/azet/harness`: `SYSTEM.md` (added to azet's instructions), `prompts/<name>.md` (called as `/name`; prompts written for azet 0.9 are read too), `extensions/*.mjs` (engine plugins, loaded at start).
- Browser: with AZET Desktop installed, the `browser` tool drives its browser (tabs, snapshot, click, fill …); a saved login is typed from AZET Pass by reference.
- Web: pages are read with `web_fetch`; searches go through a search page, so no search key is needed. With AZET Desktop installed, the agent drives its browser for pages that need a login or clicks.

The first run needs no key: it takes a free trial credit from AZET AI. Add credit at https://api.azet.io/#credits.

## How it is built

```
azet (bin/azet.mjs)          launcher: key, model catalog, profile overlay
  └─ AZET terminal UI         our build of dsh-TUI (MIT), AZET wordmark, no first-run wizard
       └─ DeepSeek Harness    agent engine (MIT): plugin composition, tools, sandbox,
                              compaction, durable sessions, sub-agents, MCP
            └─ AZET AI API    OpenAI-compatible endpoint, default model "azet" (AZET AI picks the model underneath)
```

- **Engine**: [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness), pinned to a validated release (`0.2.1-rc.5`).
- **Terminal UI**: an AZET build of [dsh-TUI](https://github.com/ccch1mneyyy/dsh-TUI). It can also run the Codex and Claude Code kernels (`/codex`, `/claude`).
- **Models**: the live AZET AI catalog (DeepSeek, Qwen, GLM, Kimi, AZET's own) is written into a profile overlay on every start; offline, the last copy is used.
- **AZET Desktop**: `azet acp` serves its chats, on AZET AI. Diagnostics go to `~/.config/azet/harness/acp.log`.
- **Privacy**: model requests go to AZET AI, unless you pick a model of a company whose key you set, or the `/claude` or `/codex` kernel: those go to that company on your own account. The DeepSeek session-log upload, the telemetry exporter and DeepSeek's own API and account connections are switched off. Everything lives in `~/.config/azet/harness`; nothing is written to `~/.dsh` or `~/.dsh-tui`.

This repository publishes the launcher and the structure. The AZET terminal UI build ships as a download with each release.

## Credits

DeepSeek Harness (MIT, DeepSeek), dsh-TUI (MIT, its authors). See `NOTICE`.

© 2026 AZET LLC.
