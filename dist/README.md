# Qdrant Team Memory — Distributable Plugin Suite

Three self-contained, zero-Python-server plugin packages backed directly by your running **Qdrant** instance (requiring only **Node.js ≥ 20**). All three share the same `~/.config/qdrant-team-memory/` configuration & `allow.txt` allowlist and stream into the same **Live Session Telemetry Dashboard** (`~/.cache/qdrant-team-memory/telemetry.jsonl`), so your friend can switch seamlessly between DeepSeek Harness, Antigravity, and Codex while keeping shared memories, code indexes, and token-savings analytics.

| Platform | Package | Install Command | Where to Configure |
|---|---|---|---|
| **DeepSeek Harness** | `dshqdrant-teamMemory-0.1.0.tgz` | `dsh plugin --profile web add ./dshqdrant-teamMemory-0.1.0.tgz` *(or **Plugins → Add plugin** in Desktop)* | **`Memory`** conversation tab, sidebar **Team Memory**, or **Settings → `dshqdrant-teamMemory`** |
| **Antigravity** | `agyqdrant-teamMemory-0.1.0.tar.gz` / `.zip` | `tar -xzf agyqdrant-teamMemory-0.1.0.tar.gz && cd agyqdrant-teamMemory && ./install.sh` | Live Web UI at **`http://127.0.0.1:8769`** *(or `configure_team_memory` MCP tool)* |
| **OpenAI Codex** | `codexqdrant-teamMemory-0.1.0.tar.gz` / `.zip` | `tar -xzf codexqdrant-teamMemory-0.1.0.tar.gz && cd codexqdrant-teamMemory && ./install.sh` | Live Web UI at **`http://127.0.0.1:8769`** *(or `configure_team_memory` MCP tool)* |

---

## Development, Sync & Testing

Run these commands from the workspace root. The shared core lives in `packages/shared-core/` and is copied into all three plugin packages.

```sh
# Sync shared core/ modules across all 3 packages and rebuild dshqdrant-teamMemory-0.1.0.tgz
node scripts/sync-and-pack.mjs

# Also build distributable .tar.gz and .zip archives for Antigravity and Codex
node scripts/sync-and-pack.mjs --archives

# Verify core/ parity without modifying files
node scripts/sync-and-pack.mjs --check

# Run the automated unit & integration test suite
node --test tests/suite.test.mjs
```

---

## First-Time Friend Setup Checklist

1. Ensure **Qdrant** is running (e.g. `http://127.0.0.1:6333`).
2. Install one or more of the packages above.
3. Open the plugin UI (**`Memory`** / **`Team Memory`** in DSH, or **`http://127.0.0.1:8769`** for Antigravity/Codex):
   - Set your **Qdrant URL** & click **Test Connection** → **Save Configuration**.
   - Open **Allowlist** and add your workspace folder (includes all subfolders & future projects automatically).
4. Start coding — open **`Live Session`** anytime to view SVG charts of tokens saved, read-guard blocks, Qdrant latency, and the live event inspector.
