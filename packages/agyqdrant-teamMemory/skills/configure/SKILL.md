---
name: configure
description: Inspect or update agyqdrant-teamMemory Qdrant URL, API key, embedding backend, allowlist folders, or launch the local Config Web UI page.
---

# Configure `agyqdrant-teamMemory`

Use this skill when the user wants to configure their Qdrant address, embedding provider, allowlist folders, or hook toggles:

1. Call `call_mcp_tool` (`ServerName: "agyqdrant-teammemory_agyqdrant-teammemory"` when installed as a plugin, or `"agyqdrant-teammemory"` if registered globally, `ToolName: "configure_team_memory"`):
   - Pass `{}` to inspect current settings, Qdrant health, and the live **Config Web UI URL** (default `http://127.0.0.1:8769`).
   - Or pass `qdrant_url`, `qdrant_api_key`, `embed_provider` (`auto|ollama|openai|builtin`), `ollama_url`, `ollama_model`, or `test_only: true`.
2. Direct the user to open the Config Web UI URL in their browser (`http://127.0.0.1:8769`) if they want to visually edit Qdrant URL, toggle hooks, manage `allow.txt`, inspect repositories, or browse/delete memories.
3. If the standalone Config UI isn't running yet, they can also launch it anytime with:
   `node ~/.gemini/config/plugins/agyqdrant-teamMemory/bin/config-ui.mjs`
