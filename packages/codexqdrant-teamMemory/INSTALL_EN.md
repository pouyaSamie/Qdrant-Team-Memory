# `codexqdrant-teamMemory` — Installation & Quick-Start Guide

Self-contained Qdrant-backed **persistent team memory**, **AST code symbol search**, **Codex lifecycle hooks** (`SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`), and a **Live Session Telemetry & Config Web UI** for **OpenAI Codex CLI & Codex Desktop**. Zero external Python server needed.

---

## 1. Prerequisites

- **Node.js >= 20**
- **Codex CLI / Codex Desktop**
- A running **Qdrant** server — either local (`http://127.0.0.1:6333`) or remote via DNS (e.g. `https://qdrant.yourdomain.com` or `http://qdrant.internal:6333`)

---

## 2. Installation

1. Extract this zip archive and run the installer:

   ```sh
   unzip codexqdrant-teamMemory-0.1.0.zip
   cd codexqdrant-teamMemory
   chmod +x install.sh
   ./install.sh
   ```

   **What `./install.sh` configures safely:**
   - Creates a local Codex Marketplace (`$CODEX_HOME/marketplaces/local-qdrant-plugins/`) and installs `codexqdrant-teammemory@local-qdrant-plugins` natively via `codex plugin marketplace add` + `codex plugin add` (backs up `config.toml` to `config.toml.bak-codexqdrant`; falls back cleanly to `[mcp_servers.codexqdrant_teammemory]` + standalone skills if the `codex` CLI is unavailable).
   - Installs hook scripts to `$CODEX_HOME/plugins/codexqdrant-teamMemory/` and merges the 4 hooks into `$CODEX_HOME/hooks.json` without overwriting existing hooks.
   - Appends a marked rules block to `$CODEX_HOME/AGENTS.md`.

2. **Quit and reopen Codex Desktop / Codex CLI.**
   - In **Codex Desktop**, **`codexqdrant-teamMemory`** appears under **Customize → Plugins** (`Installed` / `Personal`).
   - Verify via CLI anytime:
     ```sh
     codex plugin list -m local-qdrant-plugins
     codex mcp list
     ```

---

## 3. Configure Qdrant (Local or DNS) & Allowlist from the UI

All 3 plugins share one config file at `~/.config/qdrant-team-memory/config.json`.

1. Open the local Web UI in your browser: **`http://127.0.0.1:8769`**
   - Starts automatically when Codex launches the `codexqdrant_teammemory` MCP server, or run it manually anytime:
     ```sh
     node ~/.codex/plugins/codexqdrant-teamMemory/bin/config-ui.mjs
     ```
2. Open the **`Configuration`** tab.
3. Under **Qdrant Connection**, set **Qdrant URL** (always include `http://` or `https://`):
   - Local Qdrant: `http://127.0.0.1:6333`
   - Remote Qdrant via DNS / HTTPS: `https://qdrant.yourdomain.com` (or `https://qdrant.yourdomain.com:6333` / `http://qdrant.internal:6333`)
4. Enter **Qdrant API Key (optional)** if required.
5. Click **`Test Qdrant Connection`** and confirm `Connected`.
6. Under **Embedding Backend**, leave `auto` or set **Ollama URL** / **OpenAI-Compat Base URL**, keeping **Vector Dim** (`1024` default) matched to existing Qdrant collections.
7. Click **`Save Configuration`**.
8. Open **`Allowlist`** and add every workspace root folder you use in Codex (e.g. `/home/you/projects` or `/home/you/ai-lab`) with **`+ Allow (+ subfolders)`**. Only allowlisted workspaces are indexed into Qdrant.

---

## 4. Live Session Dashboard & Codex Hooks

- **`Live Session` Tab (`5s` auto-refresh):** Shows **Token Savings Spotlight** (scoped + all-time tokens saved, full-file reads avoided, cost avoided, per-platform split, stacked bar), KPI cards, Donut & 12-bucket Timeline charts, Repository Footprint, and Event Stream Inspector.
- **Codex Hooks (`~/.codex/hooks.json`):**
  - `SessionStart`: Injects `[team-memory]` brief via `hookSpecificOutput.additionalContext` and queues background repo indexing.
  - `UserPromptSubmit`: Injects matching AST symbol hints + 25-turn handoff reminder.
  - `PreToolUse`: Read guard on `Read`/`read_file` (blocks duplicate/oversized reads with AST skeleton) + optional `rtk` compression on `Bash`/`shell`/`exec_command`.
  - `PostToolUse`: Incrementally updates Qdrant after `apply_patch` / `Write` / `Edit`.

---

## 5. Uninstall & Troubleshooting

- **Clean Uninstall:** Run `~/.codex/plugins/codexqdrant-teamMemory/uninstall.sh` — removes only `codexqdrant-teamMemory` marketplace/plugin/hooks/rules entries while preserving all your existing `config.toml`, `hooks.json`, and `AGENTS.md` content.
- **Plugin not visible in Codex Desktop:** Quit **Codex Desktop** completely (not just minimize) and reopen it so it reloads `~/.codex/config.toml`.
- **Workspace not indexed in Qdrant:** Add that project's folder (or its parent folder) on the **`Allowlist`** tab at `http://127.0.0.1:8769`.
