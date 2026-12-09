# `codexqdrant-teamMemory`

Self-contained Qdrant-backed **persistent team memory**, **AST code symbol search**, **Codex lifecycle hooks** (`SessionStart`, `UserPromptSubmit`, `PreToolUse`, `PostToolUse`), and a **Live Session Telemetry & Config Web UI**.

Zero external Python/FastAPI service is needed — only **Node.js ≥ 20** and a running **Qdrant** instance.

```text
Codex CLI / Desktop (MCP + hooks.json + skills) ──▶ codexqdrant-teamMemory
                                                          │
                                                          ├──▶ Qdrant REST API (:6333)
                                                          ├──▶ Embedder (auto: Ollama bge-m3 → OpenAI → built-in)
                                                          └──▶ Live Web Dashboard (http://127.0.0.1:8769)
```

---

## Installation

1. Extract the archive and run the installer:

   ```sh
   tar -xzf codexqdrant-teamMemory-0.1.0.tar.gz
   cd codexqdrant-teamMemory
   ./install.sh
   ```

2. Quit and reopen **Codex Desktop** / **Codex CLI** (`codexqdrant-teamMemory` appears under **Customize -> Plugins -> Installed** and **Personal** via the local `local-qdrant-plugins` marketplace).

### What `./install.sh` Configures Safely
- Creates a local Codex Marketplace (`$CODEX_HOME/marketplaces/local-qdrant-plugins/`) and installs `codexqdrant-teammemory@local-qdrant-plugins` via `codex plugin marketplace add` + `codex plugin add` (backing up `config.toml` to `config.toml.bak-codexqdrant` first, with automatic standalone MCP+skills fallback if `codex` CLI is unavailable).
- Installs stable hook scripts to `$CODEX_HOME/plugins/codexqdrant-teamMemory/` and merges the 4 hook definitions into `$CODEX_HOME/hooks.json` without overwriting your existing hooks.
- Appends a marked rules block to `$CODEX_HOME/AGENTS.md`.
- Initializes `~/.config/qdrant-team-memory/config.json` if absent.

*(Clean removal anytime: `~/.codex/plugins/codexqdrant-teamMemory/uninstall.sh`.)*

---

## Open the Live Dashboard & Configure Qdrant

When Codex starts the `codexqdrant_teammemory` MCP server, the **Live Session & Configuration Dashboard** starts automatically at:

- **`http://127.0.0.1:8769`**

Or run it standalone anytime:

```sh
node ~/.codex/plugins/codexqdrant-teamMemory/bin/config-ui.mjs
```

### Quick Setup Steps
1. Open `http://127.0.0.1:8769` → click **`Configuration`**.
2. Set **Qdrant URL** (default `http://127.0.0.1:6333`) and optional **Qdrant API Key**.
3. Click **Test Connection** → **Save Configuration**.
   *(Or ask Codex directly to call `configure_team_memory` with your `qdrant_url`.)*
4. Go to **`Allowlist`** → add your workspace root folder (all subfolders & new projects inside it are automatically included; use `+ Exclude (!)` or `.team-memory-ignore` for opt-outs).

---

## Live Session Dashboard & Charts

Switch to **`Live Session`** (`5s` auto-refresh) to monitor your Codex threads in real time:

- **Session Switcher:** Filter across all sessions or inspect a single thread (`Codex`, `AGY`, `DSH` badges + active dot).
- **KPI Cards & SVG Charts:** Est. Tokens Saved, Read Guards & RTK Compressions, Memories & Code Searches, Avg Qdrant Latency (ms), **Token Savings Donut Chart**, and **12-Bucket Activity & Savings Timeline**.
- **Operation Performance & Repo Footprint:** Latency bars per operation and chunk/memory ratios per repository.
- **Live Event Stream & Inspector:** Click any hook or MCP call row to inspect its exact metadata and token savings.

---

## Hooks, Skills & MCP Tools

### MCP Tools (`codexqdrant_teammemory`)
- `get_repo_context` / `search_code` / `get_symbol` / `index_repo`
- `search_memory` / `save_memory` (`decision`, `gotcha`, `rejected_approach`, `handoff`, `architecture`)
- `configure_team_memory`

### Codex Hooks (`~/.codex/hooks.json`)
| Event | Behavior |
|---|---|
| `SessionStart` | Injects `[team-memory]` brief via `hookSpecificOutput.additionalContext` + spawns detached repo indexer |
| `UserPromptSubmit` | Injects matching AST symbol hints + 25-turn handoff reminder |
| `PreToolUse` | Read guard on `Read`/`read_file` (blocks duplicate/oversized reads with symbol outline) + optional `rtk` compression on `Bash`/`shell` |
| `PostToolUse` | Parses `apply_patch` / `Write` / `Edit` paths and updates Qdrant incrementally in the background |

---

## Troubleshooting

- **Hooks not firing in Codex:** Check `codex features list | grep hooks` (`hooks` must be `true`, default in modern Codex CLI) and confirm `~/.codex/hooks.json` contains the `codexqdrant-teamMemory` entries.
- **Uninstalling completely:** Run `~/.codex/plugins/codexqdrant-teamMemory/uninstall.sh` — it cleanly removes only `codexqdrant-teamMemory` entries while preserving your `config.toml`, other `hooks.json` entries, and `AGENTS.md` content.
