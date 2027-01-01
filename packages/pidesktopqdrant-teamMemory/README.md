# Qdrant Team Memory for PI-Desktop (`pidesktopqdrant-teamMemory`)

Native PI-Desktop plugin bringing Qdrant-backed AST codebase RAG, local JS/TS Code Graph (`explore_code`), persistent team memory, in-process token-saving guards, and the Live Session dashboard (`http://127.0.0.1:8769`) to **PI-Desktop**.

## What It Installs

- **Native PI-Desktop Plugin (`local.qdrant-team-memory`)** in `~/.pi-desktop/plugins/installed/local.qdrant-team-memory` (and/or `~/.pi-desktop-dev/plugins/installed/local.qdrant-team-memory` when running PI-Desktop in dev mode, or `$PI_DESKTOP_HOME` when set), registered in `plugins/registry.json`:
  - **MCP Server (`contributes.mcpServers`):** exposes all 8 tools (`get_repo_context`, `explore_code`, `search_code`, `get_symbol`, `index_repo`, `search_memory`, `save_memory`, `configure_team_memory`) over stdio.
  - **Trusted Agent Extension (`contributes.agentExtensions`):** runs inside PI-Desktop's agent runtime for `before_agent_start` (session brief, memory/code hints, token-efficiency rules, handoff nudges), `tool_call` (Read Guard, Bash File-Dump Guard, visual audit guard), `tool_result` (in-process RTK command output compression, search hints, post-edit background indexing), and `session_compact` cache reset.
  - **Skills (`contributes.skills` & `~/.pi/agent/skills/`):** `qdrant-team-memory-explore`, `qdrant-team-memory-handoff`, `qdrant-team-memory-configure`.
- **Global agent rules (`~/.pi/agent/AGENTS.md`):** merges a marked `<!-- qdrant-team-memory:start --> ... <!-- qdrant-team-memory:end -->` section without touching existing instructions.
- **Shared config:** reuses `~/.config/qdrant-team-memory/{config.json,allow.txt}` so memories, indexed repos, and telemetry are shared across Antigravity, Codex, OpenCode, ZCode, DeepSeek Harness, and PI-Desktop.

## Install

```sh
bash install.sh
```

To target a specific PI-Desktop data directory:

```sh
PI_DESKTOP_HOME="$HOME/.pi-desktop-dev" bash install.sh
```

Restart PI-Desktop after installation and verify **Qdrant Team Memory** appears enabled in **Plugins**.

## Uninstall

```sh
bash uninstall.sh
```

Removes the installed plugin directory, its `registry.json` entry (saving a backup first), installed skills, and the marked block in `~/.pi/agent/AGENTS.md` while preserving your shared Qdrant config and allowlist.
