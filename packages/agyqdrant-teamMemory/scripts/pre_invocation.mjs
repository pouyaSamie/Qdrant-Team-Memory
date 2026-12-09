#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { isPathAllowed, loadConfig } from "../core/config.js";
import { codeHints, computeRepoId, recentMemories, resolveRepoRoot } from "../core/store.js";

const TRIVIAL_RE =
  /^(yes|no|ok|okay|go|do it|continue|proceed|thanks|thank you|lgtm|looks good|sure)[\s!?.]*$/i;
const STEP_MILESTONES = [180, 350];

function noop() {
  process.stdout.write("{}\n");
  process.exit(0);
}

async function readStdin() {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  return Buffer.concat(chunks).toString("utf8");
}

function countCheckpoints(transcriptPath) {
  if (!transcriptPath || !fs.existsSync(transcriptPath)) return 0;
  try {
    const buf = fs.readFileSync(transcriptPath);
    let count = 0;
    const needle = Buffer.from('"type":"CHECKPOINT"');
    let idx = 0;
    while ((idx = buf.indexOf(needle, idx)) !== -1) {
      count++;
      idx += needle.length;
    }
    return count;
  } catch {
    return 0;
  }
}

function loadState(statePath) {
  try {
    return JSON.parse(fs.readFileSync(statePath, "utf8"));
  } catch {
    return { last_prompt_hash: "", last_compactions: 0, nudged_steps: [] };
  }
}

function saveState(statePath, state) {
  try {
    const tmp = `${statePath}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state), "utf8");
    fs.renameSync(tmp, statePath);
  } catch {
    // ignore
  }
}

async function main() {
  let payload = {};
  try {
    const raw = await readStdin();
    payload = raw.trim() ? JSON.parse(raw) : {};
  } catch {
    noop();
  }

  const cfg = loadConfig();
  if (!cfg.hooks.codeHints) noop();

  const workspacePaths = payload.workspacePaths || [];
  const rawRepo = workspacePaths[0] || payload.cwd || "";
  if (!rawRepo || !fs.existsSync(rawRepo) || !fs.statSync(rawRepo).isDirectory()) {
    noop();
  }

  const repoRoot = resolveRepoRoot(rawRepo);
  if (!isPathAllowed(repoRoot).allowed) noop();

  const convId = String(payload.conversationId || "default").replace(/[^a-zA-Z0-9._-]/g, "_");
  const statePath = path.join(os.tmpdir(), `agy-tm-inv-${convId}.json`);
  const state = loadState(statePath);
  const parts = [];

  const compactions = countCheckpoints(String(payload.transcriptPath || ""));
  const prevCompactions = Number(state.last_compactions || 0);
  if (compactions > prevCompactions && compactions > 0) {
    state.last_compactions = compactions;
    try {
      const repoId = computeRepoId(repoRoot);
      const mems = await Promise.race([
        recentMemories(repoId, 5, cfg, true),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 1500)),
      ]);
      if (mems.length) {
        const lines = mems.map(
          (m) => `- [${m.kind}] (${String(m.id).slice(0, 8)}) ${String(m.content || "").replace(/\s+/g, " ").slice(0, 220)}`
        );
        parts.push(`[team-memory post-compaction recall]\n${lines.join("\n").slice(0, 900)}`);
      }
    } catch {
      // fail open
    }
  }

  const prompt = String(payload.lastUserInput || "").trim();
  const promptHash = prompt ? crypto.createHash("sha1").update(prompt, "utf8").digest("hex") : "";
  if (promptHash && promptHash !== state.last_prompt_hash) {
    state.last_prompt_hash = promptHash;
    if (prompt.length >= 15 && !prompt.startsWith("/") && !TRIVIAL_RE.test(prompt)) {
      try {
        const res = await Promise.race([
          codeHints(repoRoot, prompt.slice(0, 500), 4, 0.48, cfg, {
            platform: "antigravity",
            sessionId: convId,
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 1800)),
        ]);
        if (res?.hint_block) parts.push(res.hint_block);
      } catch {
        // fail open
      }
    }
  }

  const numSteps = Number(payload.initialNumSteps || 0);
  if (!Array.isArray(state.nudged_steps)) state.nudged_steps = [];
  for (const milestone of STEP_MILESTONES) {
    if (numSteps >= milestone && !state.nudged_steps.includes(milestone)) {
      state.nudged_steps.push(milestone);
      parts.push(
        `[team-memory] Session reached ${numSteps} steps — at the next milestone, save a handoff via save_memory and recommend starting a fresh chat to cut quadratic token costs.`
      );
      break;
    }
  }

  saveState(statePath, state);
  if (!parts.length) noop();

  process.stdout.write(
    JSON.stringify({
      injectSteps: [{ systemMessage: { systemMessage: parts.join("\n\n") } }],
    }) + "\n"
  );
}

main().catch(noop);
