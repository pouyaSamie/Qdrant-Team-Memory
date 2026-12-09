# `dshqdrant-teamMemory` — Installation & Quick-Start Guide

Self-contained Qdrant-backed **persistent team memory**, **AST code symbol search**, **read guard**, **live token savings telemetry**, and **UI configuration** for **DeepSeek Harness**. Zero external Python server needed.

---

## 1. Prerequisites

- **Node.js >= 20**
- **DeepSeek Harness** (`dsh` CLI / `dsh web` or **DSH Desktop**)
- A running **Qdrant** server — either local (`http://127.0.0.1:6333`) or remote via DNS (e.g. `https://qdrant.yourdomain.com` or `http://qdrant.internal:6333`)

---

## 2. Installation

1. Extract this zip archive:

   ```sh
   unzip dshqdrant-teamMemory-0.1.0.zip
   cd dshqdrant-teamMemory
   ```

2. Install the included `.tgz` tarball into DeepSeek Harness:

   - **Using `dsh web` / CLI:**

     ```sh
     dsh plugin --profile web add ./dshqdrant-teamMemory-0.1.0.tgz
     ```

     *(If you use a custom profile other than `web`, replace `web` with your profile name.)*

   - **Using DSH Desktop:**
     If DSH Desktop manages its own profile, open **Plugins → Add plugin** in the Desktop app, choose `./dshqdrant-teamMemory-0.1.0.tgz`, and restart the app.

3. **Restart** `dsh web` or **DSH Desktop** so the new plugin loads.

---

## 3. Where to Open the UI

After restarting DeepSeek Harness:
- **Header Savings Pill:** Look for **`Saved ... tok`** beside **`Cost details`** at the top of every conversation (clicking it jumps directly to the `Memory` tab).
- **Conversation Tab:** Click **`Memory`** next to `Chat | Trajectory | Context | Fleet`.
- **Left Sidebar:** Click **`Team Memory`**.
- **Settings:** Open **Settings → `dshqdrant-teamMemory`**.

---

## 4. Configure Qdrant (Local or DNS) & Allowlist

All 3 plugins (`dshqdrant-teamMemory`, `agyqdrant-teamMemory`, `codexqdrant-teamMemory`) share one config file at `~/.config/qdrant-team-memory/config.json`.

1. Open the **`Configuration`** tab (via Settings or the `Configure` button in `Memory` / `Team Memory`).
2. Under **Qdrant Connection**, set **Qdrant URL** (always include `http://` or `https://`):
   - Local Qdrant: `http://127.0.0.1:6333`
   - Remote Qdrant via DNS / HTTPS: `https://qdrant.yourdomain.com` (or `https://qdrant.yourdomain.com:6333` / `http://qdrant.internal:6333`)
3. If your Qdrant server requires authentication, enter **Qdrant API Key (optional)**.
4. Click **`Test Connection`** to verify it returns `Connected (<N> collections)`.
5. Under **Embedding Backend**:
   - Leave **Provider** on `auto` (tries Ollama `bge-m3` → OpenAI-compat → built-in embedder), or point **Ollama URL** to your Ollama server (local or DNS).
   - Keep **Vector Dim** (`1024` default) aligned with any existing Qdrant collections.
6. Click **`Save Configuration`**.
7. Open the **`Allowlist`** tab, enter your main workspace directory (e.g. `/home/you/projects`), and click **`+ Allow (+ subfolders)`**. Use **`+ Exclude (!)`** (or place an empty `.team-memory-ignore` file) for folders you never want indexed.

---

## 5. Live Session & Token Savings Dashboard

The **`Live Session`** view (auto-refreshes every `5s`) shows:
- **Session Switcher Bar:** Inspect **This Chat**, individual sessions (`DSH`, `AGY`, `Codex`), or **All Sessions**.
- **Token Savings Spotlight:** Scoped tokens saved, All-Time Total Saved, equivalent full-file reads avoided (`~1,200 tok/file`), estimated cost avoided (`$3/M` standard & DeepSeek rates), per-platform breakdown, and a **Stacked Savings Distribution Bar**.
- **Charts & Inspector:** Token Savings Donut Chart, 12-bucket Activity & Savings Timeline, Operation Breakdown & Latency, Repository Footprint, and Live Event Stream Inspector.

---

## 6. Uninstall & Troubleshooting

- **Uninstall:** `dsh plugin --profile web remove dshqdrant-teammemory` (then restart DSH).
- **Tab not visible after installing:** Make sure you restarted `dsh web` / **DSH Desktop**; if running Desktop, check you installed the `.tgz` through **Plugins → Add plugin**.
- **DNS Qdrant connection fails:** Verify the URL includes `http://` or `https://`, DNS resolves on this machine, and Qdrant TLS cert / API key is valid.
