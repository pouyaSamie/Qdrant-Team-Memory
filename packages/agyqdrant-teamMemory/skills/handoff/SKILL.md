---
name: handoff
description: Save a compact, structured handoff memory to Qdrant before switching models, ending a work session, or pausing a long task so the next session resumes cleanly without re-reading the repo.
---

# Session Handoff (`agyqdrant-teamMemory`)

When finishing a phase, reaching high step counts, or pausing work:

1. Summarize only factual, durable state in **1–3 concise sentences**:
   - What is complete & verified (exact files, symbols, test status)
   - Current state / active blocker or open decision
   - Exact next concrete step
2. Persist it using `call_mcp_tool` on `ServerName: "agyqdrant-teammemory_agyqdrant-teammemory"` (or `"agyqdrant-teammemory"` if registered globally), `ToolName: "save_memory"`:
   - `repo_path`: active workspace root
   - `kind`: `"handoff"`
   - `content`: the 1–3 sentence summary
3. Recommend starting a fresh chat for the next phase so `SessionStart` injects this handoff cleanly without bloated history.
