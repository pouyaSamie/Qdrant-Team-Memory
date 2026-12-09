# Global Token & Memory Rules (`agyqdrant-teamMemory`)

1. **Use injected context & symbol pointers first:** Read the `SessionStart` brief and `[team-memory code hints]` first before calling `read_file`.
2. **MCP cheat sheet (`call_mcp_tool` with `ServerName: "agyqdrant-teammemory_agyqdrant-teammemory"` when installed as a plugin, or `"agyqdrant-teammemory"` if registered globally):**
   - `get_repo_context` — `{"repo_path": "..."}` (repo map + recent memories)
   - `search_code` — `{"repo_path": "...", "query": "...", "top_k": 5}` (AST symbol search)
   - `get_symbol` — `{"repo_path": "...", "file_path": "<rel>", "symbol_name": "..."}` (AST outline if `symbol_name` omitted, or exact lines)
   - `index_repo` — `{"repo_path": "..."}`
   - `search_memory` — `{"repo_path": "...", "query": "...", "kind": "", "top_k": 5}`
   - `save_memory` — `{"repo_path": "...", "content": "...", "kind": "decision|rejected_approach|gotcha|handoff|architecture", "supersedes_id": ""}`
   - `configure_team_memory` — inspect/update Qdrant address or get the local Web Config UI URL (`http://127.0.0.1:8769`).
3. **Avoid full-file & duplicate reads:** Call `get_symbol` before reading large files; use targeted `StartLine`/`EndLine` ranges only when editing.
4. **Isolate noisy exploration & logs:** Delegate 4+ file audits or noisy test-log triage to a `flash` `research` subagent.
5. **Terse-lite output & crisp memories:** Skip conversational filler, never restate unchanged code, use concise bullets while keeping file paths, symbols, commands, and errors exact. Keep `save_memory` entries to 1–3 factual sentences.
6. **Keep sessions short:** For multi-phase work, save a `handoff` via `save_memory` every 1–2 phases and recommend starting a fresh chat to avoid quadratic token growth.
