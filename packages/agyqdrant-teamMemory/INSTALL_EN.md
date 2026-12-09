# `agyqdrant-teamMemory` — Installation & Quick-Start Guide

Self-contained Qdrant-backed **persistent team memory**, **AST code symbol search**, **lifecycle token-saving hooks**, and a **Live Session Telemetry & Config Web UI** for **Antigravity**. Zero external Python server needed.

---

## 1. Prerequisites

- **Node.js >= 20**
- **Antigravity**
- A running **Qdrant** server — either local (`http://127.0.0.1:6333`) or remote via DNS (e.g. `https://qdrant.yourdomain.com` or `http://qdrant.internal:6333`)

---

## 2. Installation

1. Extract this zip archive and run the installer:

   ```sh
   unzip agyqdrant-teamMemory-0.1.0.zip
   cd agyqdrant-teamMemory
   chmod +x install.sh
   ./install.sh
   ```

2. Open or reload **Antigravity** — the plugin appears under **Customizations → Plugins → `agyqdrant-teamMemory`** (real directory at `~/.gemini/config/plugins/agyqdrant-teamMemory/`).

*(Tip: If you have an older legacy `team-memory` plugin enabled in Antigravity Customizations, disable it so hooks do not run twice.)*

---

## 3. Configure Qdrant (Local or DNS) & Allowlist from the UI

All 3 plugins (`agyqdrant-teamMemory`, `codexqdrant-teamMemory`, `dshqdrant-teamMemory`) share `~/.config/qdrant-team-memory/config.json`.

1. Open the local Web UI in your browser: **`http://127.0.0.1:8769`**
   - Starts automatically whenever Antigravity launches the plugin MCP server.
   - You can also ask Antigravity to run `/configure` (`configure_team_memory`), or start it manually anytime:
     ```sh
     node ~/.gemini/config/plugins/agyqdrant-teamMemory/bin/config-ui.mjs
     ```
2. Click the **`Configuration`** tab.
3. Under **Qdrant Connection**, set **Qdrant URL** (always include `http://` or `https://`):
   - Local Qdrant: `http://127.0.0.1:6333`
   - Remote Qdrant via DNS / HTTPS: `https://qdrant.yourdomain.com` (or `https://qdrant.yourdomain.com:6333` / `http://qdrant.internal:6333`)
4. Enter **Qdrant API Key (optional)** if your remote Qdrant instance enforces authentication.
5. Click **`Test Qdrant Connection`** and confirm it shows `Connected`.
6. Under **Embedding Backend**:
   - `auto` tries Ollama (`bge-m3`) → OpenAI-compat → built-in embedder. Update **Ollama URL** if Ollama runs on another host/DNS, and keep **Vector Dim** (`1024` default) matched to existing Qdrant collections.
7. Click **`Save Configuration`**.
8. Open **`Allowlist`**, enter your workspace root folder (e.g. `/home/you/projects`), and click **`+ Allow (+ subfolders)`** (all subfolders & new projects inside are included; use **`+ Exclude (!)`** or `.team-memory-ignore` for opt-outs).

---

## 4. Live Session Dashboard, Hooks & Skills

- **`Live Session` Tab (`5s` auto-refresh):** Shows **Token Savings Spotlight** (scoped + all-time tokens saved, full-file reads avoided, estimated cost avoided, per-platform split, stacked bar), KPI cards, Donut & 12-bucket Timeline charts, Repository Footprint, and Event Stream Inspector.
- **Included Hooks (`hooks.json`):** `SessionStart` (context brief + background indexer), `PreInvocation` (AST code hints + 25-turn handoff reminder), `PreToolUse` on `read_file` (blocks duplicate/oversized reads with AST skeleton) & `run_command` (`rtk` rewrite if `rtk` is installed), and `PostToolUse` (incremental re-index on edit/write).
- **Skills:** `/configure` and `/handoff`.

---

## 5. Uninstall & Troubleshooting

- **Uninstall:** Remove `~/.gemini/config/plugins/agyqdrant-teamMemory` (or disable it from Antigravity Customizations). Shared config remains in `~/.config/qdrant-team-memory/`.
- **Hooks don't appear active:** Ensure you ran `./install.sh` (not a symlink) and reloaded Antigravity.
- **`http://127.0.0.1:8769` doesn't open before a chat starts:** Run `node ~/.gemini/config/plugins/agyqdrant-teamMemory/bin/config-ui.mjs`.
