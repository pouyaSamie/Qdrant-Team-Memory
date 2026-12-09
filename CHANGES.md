# Changelog & Audit Remediation Report

This document records all fixes, hardening improvements, tooling additions, and test coverage applied across the **Qdrant Team Memory** plugin suite (`agyqdrant-teamMemory`, `codexqdrant-teamMemory`, and `dshqdrant-teamMemory`), along with the technical rationale for each change.

---

## Summary of Changes

| # | Severity | Scope | Files Modified / Added | Summary |
|---|---|---|---|---|
| 1 | High | Shared Core | `core/embedder.js` | Unicode tokenization & code-point-safe trigrams in `builtinEmbed` |
| 2 | High | Shared Core + DSH UI | `core/http-api.js`, `core/config-ui-html.js`, `dshqdrant-teamMemory-0.1.0/src/client.js` | Return HTTP 503/4xx on unavailable Qdrant & handle `unavailable` in UIs |
| 3 | High | DeepSeek Harness | `dshqdrant-teamMemory-0.1.0/src/index.js` | Enforce `isPathAllowed` in Read Guard, cap memory maps, use session `cwd` for `indexFile` |
| 4 | High | Shared Core | `core/store.js`, `core/qdrant.js` | Global sort before slicing in `recentMemories`/`listMemories`; direct UUID lookup in `deleteMemory` |
| 5 | High | Shared Core | `core/store.js` | Enforce repo-root boundary, allowlist, file size limit, and binary check in `getSymbol` |
| 6 | High | Antigravity | `rules/AGENTS.md`, `skills/configure/SKILL.md`, `skills/handoff/SKILL.md` | Document plugin-namespaced MCP server name (`agyqdrant-teammemory_agyqdrant-teammemory`) |
| 7 | Medium | Shared Core | `core/store.js` | Compute embeddings before deleting prior Qdrant vectors in `indexRepo` & `indexFile` |
| 8 | Medium | Shared Core | `core/qdrant.js` | Ensure payload indexes even on pre-existing collections |
| 9 | Medium | Shared Core | `core/http-api.js` | Mask API keys on `GET`, preserve `"***"` on `PUT`, validate `Host`/`Origin`, sanitize `limit` & `DELETE` ID |
| 10 | Medium | Shared Core | `core/qdrant.js`, `core/store.js` | Differentiate HTTP 4xx errors (auth / dimension mismatch) from network unavailability |
| 11 | Medium | Shared Core | `core/chunker.js` | String-, template-literal-, and comment-aware brace scanning in `findBraceBlockEnd` |
| 12 | Medium | Codex | `codexqdrant-teamMemory/scripts/pre_tool_use.mjs` | Bound `state.reads` and `state.warned_large` to prevent unbounded state-file growth |
| 13 | Medium | Repo / Tooling | `scripts/sync-and-pack.mjs`, `dshqdrant-teamMemory-0.1.0/src/`, `tests/suite.test.mjs`, `README.md` | Add core sync/pack script, editable DSH source, automated test suite, and updated README |
| 14 | Low | Shared Core | `core/telemetry.js` | Add atomic lockfile with stale-lock recovery around `maybeTrim` |
| 15 | Low | Antigravity + Codex | `agyqdrant-teamMemory/scripts/pre_run_command.mjs`, `codexqdrant-teamMemory/scripts/pre_tool_use.mjs` | Require every `&&` segment to be either allowlisted or a safe `cd` prefix |
| 16 | Low | DeepSeek Harness UI | `dshqdrant-teamMemory-0.1.0/src/client.js` | Fix duplicate `if/else` branch so manual Refresh updates clean config forms |
| 17 | Low | Web UI + DSH UI | `core/config-ui-html.js`, `dshqdrant-teamMemory-0.1.0/src/client.js` | Expose `configUiPort` in the Configuration tab |
| 18 | Low | Antigravity + Codex | `agyqdrant-teamMemory/hooks.json`, `pre_read_guard.mjs`, both `install.sh` scripts | Add `view_file` / `AbsolutePath` support to Read Guard and fix `v$(node -v)` double-`v` typo |

---

## Detailed Changes & Rationale

### 1. Unicode Support in `builtinEmbed`
- **File:** `core/embedder.js`
- **Change:** Replaced the ASCII-only tokenizer `/[a-z0-9_]+/g` with `/[\p{L}\p{N}_]+/gu` and switched trigram slicing to iterate over Unicode code points via `Array.from(tok)`.
- **Reason:** Previously, any non-ASCII text (e.g., Persian, Arabic, CJK, Cyrillic) matched zero tokens and caused `builtinEmbed` to return the degenerate unit vector `[1, 0, 0, ...]`. Whenever `embedProvider` fell back to `builtin`, all non-ASCII memories had cosine similarity `1.0` with one another and `0.0` with ASCII queries, completely breaking semantic search for non-English content.

### 2. Accurate Offline / Error Reporting in HTTP API & UIs
- **Files:** `core/http-api.js`, `core/config-ui-html.js`, `dshqdrant-teamMemory-0.1.0/src/client.js`
- **Change:**
  - Updated `POST /api/repos/index`, `POST /api/memories`, and `POST /api/memories/search` in `core/http-api.js` to return HTTP `503` (or the upstream `4xx` status) with an `error` field whenever `store.js` returns `{ unavailable: true }`.
  - Added defensive `res.unavailable` / `res.saved === false` checks in both `core/config-ui-html.js` (`indexRepo`) and `dshqdrant-teamMemory-0.1.0/src/client.js` (`handleIndexRepo`, `handleSaveMemory`) before clearing form inputs or displaying a success banner.
- **Reason:** Because `saveMemory` and `indexRepo` fail open by returning `{ unavailable: true, saved: false }` instead of throwing, the HTTP API previously returned HTTP `200`. Both UIs treated that as a success—displaying a green `"Indexed 0 files (0 chunks)"` or `"Memory saved"` banner and wiping the user's memory draft while Qdrant was unreachable.

### 3. DeepSeek Harness Read Guard Allowlist, Memory Bounds & Workspace Root
- **File:** `dshqdrant-teamMemory-0.1.0/src/index.js`
- **Change:**
  - Added `if (!isPathAllowed(filePath).allowed) return undefined;` to `ctx.tools.guard`.
  - Added eviction caps for `sessionReads` (max 50 sessions), per-session `st.reads` (prune to 60 above 80), and `st.largeWarned` (prune to 60 above 80).
  - Updated `ctx.tools.guard` and `ctx.on("tools/post-execute")` to prefer `execution.agent.session.cwd` / `execution.cwd` / `execution.workspace` over `path.dirname(filePath)` when resolving the repository root.
- **Reason:** Unlike Antigravity and Codex, the DSH Read Guard previously intercepted every file read regardless of `allow.txt` or `.team-memory-ignore`, and kept per-session read maps in memory indefinitely. Passing `path.dirname(filePath)` to `indexFile` also caused non-Git workspaces to compute separate `local/<subdir>-<hash>` repository IDs for nested directories instead of indexing under the workspace root.

### 4. Global Sorting Before Slicing & Direct UUID Deletion for Memories
- **Files:** `core/store.js`, `core/qdrant.js`
- **Change:**
  - Added `getPointsByIds()` in `core/qdrant.js`.
  - Updated `recentMemories()` and `listMemories()` in `core/store.js` to sanitize `limit` and scroll up to `MAX_MEMORY_SCROLL` (5,000) records **before** sorting descending by `created_at` and slicing to `limit`.
  - Updated `deleteMemory()` to fetch full UUIDs directly via `getPointsByIds()` (O(1), regardless of active flag or collection size) and scan up to `MAX_MEMORY_SCROLL` across all points for prefix matches.
- **Reason:** Qdrant's `scroll` endpoint does not return points ordered by `created_at`. Stopping the scroll loop as soon as `items.length >= limit` meant newer memories could be dropped before sorting once a collection exceeded `limit` (e.g., 200 items). Relying on `listMemories("", 1000)` in `deleteMemory()` also made it impossible to delete memories past the first 1,000 or already-deactivated memories.

### 5. Security & Safety Guardrails in `getSymbol`
- **File:** `core/store.js`
- **Change:** Enforced canonical `realpathSync` verification that the target file resides inside `repoRoot`, checked `isPathAllowed(realTarget)`, enforced a 2 MiB maximum file size (`MAX_SYMBOL_FILE_BYTES`), and rejected binary files containing NUL bytes in the first 8 KiB.
- **Reason:** Previously, `getSymbol()` accepted arbitrary absolute paths or `../` traversals outside the repository and called `fs.readFileSync(target, "utf8")` without allowlist, size, or binary checks.

### 6. Antigravity Plugin MCP Server Namespace Documentation
- **Files:** `agyqdrant-teamMemory-0.1.0/agyqdrant-teamMemory/rules/AGENTS.md`, `skills/configure/SKILL.md`, `skills/handoff/SKILL.md`
- **Change:** Updated MCP instructions to reference `ServerName: "agyqdrant-teammemory_agyqdrant-teammemory"` when installed as an Antigravity plugin (while keeping `"agyqdrant-teammemory"` noted for standalone global registrations).
- **Reason:** Antigravity namespaces plugin-bundled MCP servers as `<plugin.name>_<mcpServer.key>` (verified against installed Antigravity plugins). Hardcoding only the unprefixed key risked tool-lookup mismatches when the agent followed `AGENTS.md` or the bundled skills.

### 7. Embed Before Delete in `indexRepo` and `indexFile`
- **File:** `core/store.js`
- **Change:** Moved all `embedBatch()` calls ahead of `deleteByFilter()` for modified and deleted files in both `indexRepo()` and `indexFile()`.
- **Reason:** Previously, existing vectors for modified files were deleted from Qdrant before calling `embedBatch()`. A transient Ollama/OpenAI timeout or rate-limit error would wipe the old vectors while leaving the local cache unsaved and the repository partially unindexed.

### 8. Ensure Payload Indexes on Pre-Existing Collections
- **File:** `core/qdrant.js`
- **Change:** Tracked ensured `(qdrantUrl, collectionName, dim)` tuples in an in-process cache and ran the best-effort payload index creation loop once per process even when the collection already existed.
- **Reason:** Previously, `ensureCollection()` returned immediately when `collectionExists()` was `true`, so pre-existing or externally created collections never received the `repo_id`, `file_path`, `kind`, and `active` keyword/bool indexes needed for fast filtered queries and facets.

### 9. HTTP API Security & Input Validation Hardening
- **File:** `core/http-api.js`
- **Change:**
  - Masked `qdrantApiKey` and `openaiApiKey` as `"***"` (with `hasQdrantApiKey` / `hasOpenaiApiKey` flags) in `GET /api/overview` and `GET /api/config`.
  - Preserved stored secrets on `PUT /api/config` and `POST /api/test-qdrant` when `"***"` is submitted unchanged.
  - Added `Host` header validation (restricting standalone UI servers to `localhost` / `127.0.0.1` / `[::1]`) and `Origin` header checks on mutating HTTP methods (`POST`, `PUT`, `DELETE`, `PATCH`).
  - Sanitized `limit` query parameters on `/api/telemetry` and `/api/memories` so non-numeric values like `?limit=abc` fall back cleanly instead of producing `NaN`.
  - Wrapped `decodeURIComponent` on `DELETE /api/memories/:id` in `try/catch` to return HTTP `400` instead of `500` on malformed percent-encoding.
- **Reason:** Exposed plaintext API keys in `GET` responses, missing `Host`/`Origin` checks (DNS rebinding / local CSRF), `NaN` limits causing full-collection scans returning `[]`, and unhandled `URIError` exceptions posed security and reliability risks.

### 10. Clearer Diagnostics for Qdrant HTTP 4xx Errors
- **Files:** `core/qdrant.js`, `core/store.js`
- **Change:** Tagged HTTP error objects from Qdrant with `isQdrantHttpError = true` and updated `unavailable()` in `core/store.js` to emit explicit messages for authentication failures (`401`/`403`), vector dimension mismatches (`400`), and other `4xx` rejections while preserving the `unavailable: true` contract.
- **Reason:** Misconfigured `embedDim` or invalid API keys previously surfaced the generic `"Qdrant or embedding backend is unreachable"` message, obscuring the actual root cause.

### 11. String- and Comment-Aware Brace Scanning in `chunker.js`
- **File:** `core/chunker.js`
- **Change:** Rewrote `findBraceBlockEnd()` as a lightweight lexer tracking `//` line comments, `/* ... */` block comments, `'...'`, `"..."`, and `` `...` `` strings with escape sequences and `${...}` template interpolation nesting.
- **Reason:** The previous character-by-character `{`/`}` counter terminated functions prematurely whenever a brace appeared inside a string literal or comment (for example, `const s = "}";`), truncating symbol boundaries and line ranges.

### 12. Bounded Read-Guard State in Codex
- **File:** `codexqdrant-teamMemory-0.1.0/codexqdrant-teamMemory/scripts/pre_tool_use.mjs`
- **Change:** Pruned `state.reads` to the 60 most recent entries once it exceeds 80, and capped `state.warned_large` to the last 60 entries above 80.
- **Reason:** Brought Codex into parity with Antigravity's `pre_read_guard.mjs` so long-lived sessions do not grow temp state files indefinitely.

### 13. Central Sync/Pack Script, Editable DSH Source, Automated Tests & README
- **Files Added / Updated:** `scripts/sync-and-pack.mjs`, `dshqdrant-teamMemory-0.1.0/src/`, `tests/suite.test.mjs`, `README.md`
- **Change:**
  - Extracted the DSH plugin into an editable `dshqdrant-teamMemory-0.1.0/src/` directory.
  - Added `scripts/sync-and-pack.mjs` to mirror canonical `core/` files across Antigravity, Codex, and DSH, rebuild `dshqdrant-teamMemory-0.1.0.tgz`, optionally generate `.tar.gz` archives (`--archives`), and verify parity (`--check`).
  - Added a zero-dependency Node test suite (`tests/suite.test.mjs`) with an in-memory mock Qdrant server covering every fix.
  - Updated `README.md` with accurate direct-install paths, sync/pack commands, and test instructions.
- **Reason:** Eliminates manual copy-paste drift across the three duplicated `core/` directories, makes the DSH package maintainable without hand-unpacking `.tgz` files, aligns documentation with the repository layout, and enables automated regression verification.

### 14. Race-Safe Lockfile for Telemetry Trimming
- **File:** `core/telemetry.js`
- **Change:** Wrapped `maybeTrim()` with an exclusive lockfile (`fs.openSync(..., "wx")`) with 10-second stale-lock recovery and guaranteed cleanup in `finally`.
- **Reason:** Multiple hooks and background indexers append to `telemetry.jsonl` concurrently across platforms; locking prevents simultaneous trims from clobbering each other's writes.

### 15. Strict `&&` Chain Validation in RTK Command Rewrite Hooks
- **Files:** `agyqdrant-teamMemory-0.1.0/agyqdrant-teamMemory/scripts/pre_run_command.mjs`, `codexqdrant-teamMemory-0.1.0/codexqdrant-teamMemory/scripts/pre_tool_use.mjs`
- **Change:** Changed `isSafeAllowlisted()` so every `&&`-separated segment must either match `ALLOW_PREFIXES` or be a safe `cd <dir>` command (with at least one allowlisted command present).
- **Reason:** Previously, `segments.some(...)` allowed any arbitrary non-allowlisted command chained with `&& git status` (e.g., `rm -rf ... && git status`) to be passed to `rtk rewrite`.

### 16. Config Form Refresh Fix in DSH Client UI
- **File:** `dshqdrant-teamMemory-0.1.0/src/client.js`
- **Change:** Added a `cfgDirtyRef` flag and `updateCfgForm` helper so non-silent `loadAll()` calls update `cfgForm` with fresh server config whenever the user has not edited the form, resetting `cfgDirtyRef` on save.
- **Reason:** Previously, both branches of `if (!silent) ... else ...` ran the exact same `setCfgForm((prev) => prev || ov.config)` expression, so clicking Refresh never reflected external `config.json` edits.

### 17. Expose `configUiPort` in Configuration Forms
- **Files:** `core/config-ui-html.js`, `dshqdrant-teamMemory-0.1.0/src/client.js`
- **Change:** Added a numeric `Config UI Port` (`1024–65535`) input field to the Configuration tab and wired it into `saveConfig()`.
- **Reason:** `configUiPort` was already supported and normalized in `core/config.js`, but users previously had to hand-edit `~/.config/qdrant-team-memory/config.json` to change it.

### 18. Antigravity `view_file` Read Guard Support & Installer Version Typo
- **Files:** `agyqdrant-teamMemory-0.1.0/agyqdrant-teamMemory/hooks.json`, `agyqdrant-teamMemory-0.1.0/agyqdrant-teamMemory/scripts/pre_read_guard.mjs`, `agyqdrant-teamMemory-0.1.0/agyqdrant-teamMemory/install.sh`, `codexqdrant-teamMemory-0.1.0/codexqdrant-teamMemory/install.sh`
- **Change:**
  - Expanded the `PreToolUse` read-guard matcher in `hooks.json` to `"read_file|view_file"` and accepted `args.AbsolutePath` in `pre_read_guard.mjs`.
  - Changed `found v$(node -v)` to `found $(node -v)` in both `install.sh` scripts.
- **Reason:** Ensures legacy IDE `view_file` calls are guarded consistently with `PostToolUse`'s legacy edit matchers, and removes the duplicate `vv` prefix (e.g., `vv18.20.0`) in the Node version error message.

---

## Verification

All checks were executed after syncing and repacking:

- `node --test tests/suite.test.mjs` — **12 / 12 passed** across 5 test suites.
- `node scripts/sync-and-pack.mjs --check` — verified byte-for-byte SHA-256 parity across all 8 `core/` files in Antigravity, Codex, and DSH (including inside the rebuilt `dshqdrant-teamMemory-0.1.0.tgz`).
- `node --check` — passed on all `.js` and `.mjs` files across the workspace and extracted DSH `.tgz`.
- `bash -n` — passed on all `.sh` installer, uninstaller, and launcher scripts.
