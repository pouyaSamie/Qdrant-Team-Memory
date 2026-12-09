# `agyqdrant-teamMemory`

Self-contained Qdrant-backed **persistent team memory**, **AST code symbol search**, **token-saving Antigravity lifecycle hooks**, and a **Live Session Telemetry & Config Web UI**.

Zero external Python/FastAPI server is needed — only **Node.js ≥ 20** and a running **Qdrant** instance.

```text
Antigravity (MCP + 5 Lifecycle Hooks) ──▶ agyqdrant-teamMemory
                                              │
                                              ├──▶ Qdrant REST API (:6333)
                                              ├──▶ Embedder (auto: Ollama bge-m3 → OpenAI → built-in)
                                              └──▶ Live Web Dashboard (http://127.0.0.1:8769)
```

---

## Installation

1. Extract the archive and run the installer:

   ```sh
   tar -xzf agyqdrant-teamMemory-0.1.0.tar.gz
   cd agyqdrant-teamMemory
   ./install.sh
   ```

2. Reload Antigravity (the plugin appears under **Customizations → Plugins** as **`agyqdrant-teamMemory`**).

*The installer creates `~/.config/qdrant-team-memory/config.json` (if missing) and installs a real directory copy into `~/.gemini/config/plugins/agyqdrant-teamMemory/` with resolved script paths.*

---

## Open the Live Dashboard & Configure Qdrant

Once Antigravity loads the MCP server, the **Live Session & Configuration Dashboard** starts automatically at:

- **`http://127.0.0.1:8769`**

You can also launch it manually anytime in any terminal:

```sh
node ~/.gemini/config/plugins/agyqdrant-teamMemory/bin/config-ui.mjs
```

### Quick Setup Steps
1. Open `http://127.0.0.1:8769` → click **`Configuration`**.
2. Enter your **Qdrant URL** (default `http://127.0.0.1:6333`) and optional **Qdrant API Key**.
3. Click **Test Connection** → **Save Configuration**.
   *(Alternatively, just ask Antigravity to call `configure_team_memory` with your `qdrant_url`.)*
4. Go to **`Allowlist`** → add your workspace root folder (all subfolders & future projects inside it are automatically included; use `+ Exclude (!)` to opt a subfolder out, or place `.team-memory-ignore` inside any folder).

---

## Live Session Dashboard & Charts

The **`Live Session`** tab (auto-refreshes every 5s) gives full visibility into how much context and time the plugin saves:

- **Session Switcher:** Filter across all sessions or drill into an individual conversation (`AGY`, `DSH`, `Codex` badges + active status dot).
- **KPI Strip:** Est. Tokens Saved, Guards & Rewrites, Memories & Searches, Avg Qdrant Latency (ms).
- **Token Savings Breakdown (SVG Donut Chart):** Read Guard (Large), Read Guard (Duplicate), Symbol Slicing, Code Hints & Briefs, and RTK Compression.
- **Activity & Savings Timeline:** 12-bucket chart showing event density vs. token savings over time.
- **Operation Breakdown & Repo Footprint:** Average Qdrant latency per tool + indexed chunks vs. memories per repo.
- **Live Event Stream & Inspector:** Click any event row to view exact timestamp, session, repo, latency, and token savings.

---

## Hooks & MCP Tools Reference

### MCP Tools (`agyqdrant-teammemory_qdrant`)
- `get_repo_context` — Repo map + git branch/recent commits + top 5 active memories
- `search_code` — Semantic AST symbol search returning file + line ranges
- `get_symbol` — Compact `## Symbols` outline or numbered symbol slice
- `index_repo` — Incremental SHA-1 repo indexer (respects `allow.txt`)
- `search_memory` / `save_memory` — Persistent `decision`, `gotcha`, `rejected_approach`, `handoff`, and `architecture` storage
- `configure_team_memory` — Inspect/update Qdrant URL or retrieve the Config Web UI URL

### Antigravity Lifecycle Hooks (`hooks.json`)
| Hook | Purpose |
|---|---|
| `SessionStart` | Injects `[team-memory]` brief + queues detached incremental repo index |
| `PreInvocation` | Injects AST symbol hints (`score >= 0.48`), post-compaction memory recall, and step 180/350 handoff nudge |
| `PreToolUse` (`read_file`) | Blocks unchanged duplicate reads (12-step window) & first unbounded `>400`-line read with inline outline |
| `PreToolUse` (`run_command`) | Optional `rtk` output compression for read-only/test commands (auto-skips if `rtk` is absent) |
| `PostToolUse` | Spawns detached incremental file re-indexing after edits on allowlisted paths |

*(All hooks are fail-open and toggleable in the dashboard's **Configuration** tab. Use `/handoff` and `/configure` skills anytime.)*

---

## Troubleshooting

- **Plugin page shows old/missing UI:** Ensure you ran `./install.sh` (which copies files directly rather than symlinking) and reloaded Antigravity.
- **Port `8769` already in use:** That means another running session already hosts the Config Web UI at `http://127.0.0.1:8769` — open that URL directly, or change `configUiPort` in `~/.config/qdrant-team-memory/config.json`.
- **Unload Ollama VRAM:** Click **Free Ollama VRAM** in the top bar of the Web UI.
