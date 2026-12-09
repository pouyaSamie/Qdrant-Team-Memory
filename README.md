# Qdrant Team Memory

Qdrant-backed plugins that give Codex, Antigravity, and DeepSeek Harness shared project memory and semantic code search across sessions.

## Install from the Codex marketplace catalog

```sh
codex plugin marketplace add pouyaSamie/Qdrant-Team-Memory
codex plugin add codexqdrant-teammemory@qdrant-team-memory
```

Reopen Codex and look for Qdrant Team Memory under Plugins.

## Install from source

Use Node.js 20 or later and a running Qdrant instance. Clone this repository and run the command for your harness from the repository root.

| Harness | Install | Setup guide |
| --- | --- | --- |
| Antigravity | `bash packages/agyqdrant-teamMemory/install.sh` | [Antigravity plugin](packages/agyqdrant-teamMemory/README.md) |
| Codex | `bash packages/codexqdrant-teamMemory/install.sh` | [Codex plugin](packages/codexqdrant-teamMemory/README.md) |
| DeepSeek Harness | Run `node scripts/sync-and-pack.mjs`, then `dsh plugin --profile web add "$PWD/dist/dshqdrant-teamMemory-0.1.0.tgz"`. | [DeepSeek Harness plugin](packages/dshqdrant-teamMemory/README.md) |

Reopen your harness after installation. Open the local dashboard at `http://127.0.0.1:8769` for Codex or Antigravity, or open **Team Memory** in DeepSeek. Set your Qdrant endpoint, test the connection, then add your workspace to the allowlist.

## Build and test

The shared implementation lives in `packages/shared-core/`. The packaging script copies it into each plugin so the packages can be installed independently.

```sh
node scripts/sync-and-pack.mjs --check
node --test tests/suite.test.mjs
node --test packages/shared-core/test.mjs
node scripts/sync-and-pack.mjs --archives
```

The archive build uses `tar` and `zip`. The shared-core suite includes a live Qdrant check when a local instance is reachable. See the [archive installation guide](dist/README.md) for the generated files and the [changelog](CHANGES.md) for the imported update.
