---
name: qdrant-team-memory-handoff
description: Save a compact, structured handoff memory to Qdrant before switching sessions, pausing, or ending a long PI-Desktop task so the next session resumes cleanly.
---

# Session Handoff (`pidesktopqdrant-teamMemory`)

When finishing a phase, hitting high turn counts, or pausing work:

1. Summarize durable state in **1–3 factual sentences**:
   - Completed & verified work (exact files, symbols, test results)
   - Current state / open decision or blocker
   - Next concrete step
2. Save via MCP tool `save_memory`:
   - `repo_path`: active workspace root
   - `kind`: `"handoff"`
   - `content`: the 1–3 sentence summary
3. Recommend starting a fresh PI-Desktop session for the next phase so the session brief and `get_repo_context` load this handoff cleanly.
