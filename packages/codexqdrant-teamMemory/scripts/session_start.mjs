#!/usr/bin/env node
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  formatTokenEfficiencyRules,
  isPathAllowed,
  loadEffectiveConfig,
  shouldRunHook,
  touchActiveSession,
} from "../core/config.js";
import { computeRepoId, recentMemories, resolveRepoRoot } from "../core/store.js";
import { recordEvent } from "../core/telemetry.js";

const MAX_BRIEF_CHARS = 400;

function failOpen() {
  process.stdout.write(JSON.stringify({ continue: true }) + "\n");
  process.exit(0);
}

async function readStdin() {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  return Buffer.concat(chunks).toString("utf8");
}

async function main() {
  let payload = {};
  try {
    const raw = await readStdin();
    payload = raw.trim() ? JSON.parse(raw) : {};
  } catch {
    failOpen();
  }

  const sessId = String(payload.session_id || payload.conversationId || "default");
  touchActiveSession("codex", sessId);
  const cfg = loadEffectiveConfig({ platform: "codex", sessionId: sessId });
  const rulesBlock = formatTokenEfficiencyRules(cfg);
  if (!shouldRunHook(cfg, "sessionBrief") && !rulesBlock) failOpen();

  const rawRepo = payload.cwd || payload.workspace || "";
  if (!rawRepo || !fs.existsSync(rawRepo) || !fs.statSync(rawRepo).isDirectory()) {
    failOpen();
  }

  const repoRoot = resolveRepoRoot(rawRepo);
  if (!isPathAllowed(repoRoot).allowed) failOpen();

  const repoId = computeRepoId(repoRoot);
  const t0 = Date.now();
  try {
    if (shouldRunHook(cfg, "postEditIndex")) {
      const bgScript = path.resolve(
        path.dirname(fileURLToPath(import.meta.url)),
        "../bin/bg-index.mjs"
      );
      const child = spawn(process.execPath, [bgScript, "repo", repoRoot], {
        detached: true,
        stdio: "ignore",
        env: { ...process.env, QDRANT_TM_PLATFORM: "codex", QDRANT_TM_SESSION_ID: sessId },
      });
      child.unref();
    }
  } catch {
    // non-fatal
  }

  let memories = [];
  if (shouldRunHook(cfg, "sessionBrief")) {
    try {
      memories = await Promise.race([
        recentMemories(repoId, 2, cfg, true),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 3500).unref()),
      ]);
    } catch {
      memories = [];
    }
  }

  let brief = "";
  if (memories.length) {
    const header = `[team-memory] repo=${repoId}`.slice(0, 200);
    const lineBudget = Math.floor((MAX_BRIEF_CHARS - header.length) / memories.length) - 1;
    const lines = memories.map(({ kind, content }) =>
      `- [${kind}] ${content.replace(/\s+/g, " ").trim()}`.slice(0, lineBudget).replace(/[\uD800-\uDBFF]$/, "")
    );
    brief = [header, ...lines].join("\n");
  }
  const combined = [brief, rulesBlock].filter(Boolean).join("\n\n");
  if (!combined) failOpen();
  recordEvent({
    platform: "codex",
    sessionId: sessId,
    repoId,
    event: memories.length ? "session_start" : "token_efficiency_rules",
    ...(memories.length ? { memoryIds: memories.map(m => m.id) } : {}),
    latencyMs: Date.now() - t0,
    contextBytes: Buffer.byteLength(combined, "utf8"),
    detail: memories.length ? `${memories.length} memories loaded` : "token-efficiency rules",
  });
  process.stdout.write(
    JSON.stringify({
      continue: true,
      hookSpecificOutput: {
        hookEventName: "SessionStart",
        additionalContext: combined,
      },
    }) + "\n",
    () => process.exit(0)
  );
}

main().catch(failOpen);
