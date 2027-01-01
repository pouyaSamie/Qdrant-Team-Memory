// pidesktopqdrant-teamMemory trusted agent extension for PI-Desktop.
// Provides Read & Bash File-Dump Guard, visual audit guard, in-process RTK
// command compression, system-prompt session briefs/hints/token-efficiency rules,
// background Qdrant indexing, compaction reset, and telemetry.
import { spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { buildFileSkeleton } from "../core/chunker.js";
import { bashReadGuardPaths, compressCommandOutput } from "../core/compressor.js";
import {
  areRulesEnabled,
  expandUser,
  formatTokenEfficiencyRules,
  getReadGuardPolicy,
  getTokenEfficiencyRules,
  isImageFilePath,
  isPathAllowed,
  loadEffectiveConfig,
  shouldRunHook,
  touchActiveSession,
} from "../core/config.js";
import { explorationQuery, retrievalState, retrieveContext } from "../core/retrieval.js";
import { computeRepoId, resolveRepoRoot } from "../core/store.js";
import { recordEvent } from "../core/telemetry.js";

const THIS_DIR =
  typeof __dirname !== "undefined" ? __dirname : path.dirname(fileURLToPath(import.meta.url));
const PLUGIN_DIR = path.resolve(THIS_DIR, "..");
const BG_INDEX_SCRIPT = path.join(PLUGIN_DIR, "bin", "bg-index.mjs");
const MAX_READ_BYTES = 2 * 1024 * 1024;

const sessionStates = (globalThis.__piDesktopQdrantTmSessions ??= new Map());
const indexedSessions = (globalThis.__piDesktopQdrantTmIndexed ??= new Set());

function getSessionState(sessionKey) {
  let st = sessionStates.get(sessionKey);
  if (!st) {
    if (sessionStates.size >= 50) {
      const oldestKey = sessionStates.keys().next().value;
      if (oldestKey !== undefined) sessionStates.delete(oldestKey);
    }
    st = {
      directory: "",
      step: 0,
      reads: new Map(),
      largeWarned: new Set(),
      visualWarned: new Set(),
      efficiencyRulesSent: false,
      retrieval: retrievalState(),
      totalSteps: 0,
      lastNudgeStep: 0,
    };
    sessionStates.set(sessionKey, st);
  }
  return st;
}

function getFileSha1(filePath) {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return null;
    if (stat.size > 4_000_000) return `${stat.size}:${Math.trunc(stat.mtimeMs)}`;
    const buf = fs.readFileSync(filePath);
    return crypto.createHash("sha1").update(buf).digest("hex");
  } catch {
    return null;
  }
}

export function resolveNodeBinary(execPath = process.execPath, env = process.env) {
  const override = String(env?.QDRANT_TM_NODE_BIN || "").trim();
  if (override && fs.existsSync(override)) return override;
  if (/^node(\.exe)?$/i.test(path.basename(String(execPath || "")))) return execPath;

  const binName = process.platform === "win32" ? "node.exe" : "node";
  const pathDirs = String(env?.PATH || "").split(path.delimiter).filter(Boolean);
  const candidates = pathDirs.map((dir) => path.join(dir, binName));
  if (process.platform !== "win32") {
    candidates.push("/usr/local/bin/node", "/usr/bin/node", "/opt/homebrew/bin/node");
  }
  for (const candidate of candidates) {
    try {
      if (process.platform === "win32") {
        if (fs.existsSync(candidate)) return candidate;
      } else {
        fs.accessSync(candidate, fs.constants.X_OK);
        return candidate;
      }
    } catch {
      // try next candidate
    }
  }
  return "node";
}

function spawnBgIndex(mode, repoPath, filePath, sessionId) {
  try {
    if (process.env.PIDESKTOP_TM_NO_BG_INDEX === "1") return;
    if (!fs.existsSync(BG_INDEX_SCRIPT)) return;
    const args =
      mode === "file"
        ? [BG_INDEX_SCRIPT, "file", repoPath, filePath]
        : [BG_INDEX_SCRIPT, "repo", repoPath];
    const child = spawn(resolveNodeBinary(), args, {
      detached: true,
      stdio: "ignore",
      env: {
        ...process.env,
        QDRANT_TM_PLATFORM: "pidesktop",
        QDRANT_TM_SESSION_ID: String(sessionId || "pidesktop"),
      },
    });
    child.unref();
  } catch {
    // fail open
  }
}

function maybeQueueInitialRepoIndex(sessionKey, directory, cfg) {
  if (!shouldRunHook(cfg, "postEditIndex") || !directory || !isPathAllowed(directory).allowed) return;
  const key = `${sessionKey}:${directory}`;
  if (indexedSessions.has(key)) return;
  indexedSessions.add(key);
  if (indexedSessions.size > 60) {
    const first = indexedSessions.values().next().value;
    if (first !== undefined) indexedSessions.delete(first);
  }
  try {
    const repoRoot = resolveRepoRoot(directory);
    if (isPathAllowed(repoRoot).allowed) {
      spawnBgIndex("repo", repoRoot, "", sessionKey);
    }
  } catch {
    // fail open
  }
}

function resolveSessionContext(ctx) {
  const sessionKey = String(
    ctx?.sessionId || ctx?.session?.id || process.env.PI_SESSION_ID || process.env.PIDESKTOP_SESSION_ID || "pidesktop"
  ).trim() || "pidesktop";
  const directory = String(ctx?.cwd || process.cwd() || "").trim();
  return { sessionKey, directory };
}

function syncDirectoryState(st, directory) {
  if (directory && st.directory !== directory) {
    st.directory = directory;
    st.retrieval = retrievalState();
    st.efficiencyRulesSent = false;
  }
}

function handleToolCall(event, ctx) {
  const { sessionKey, directory } = resolveSessionContext(ctx);
  touchActiveSession("pidesktop", sessionKey);
  const cfg = loadEffectiveConfig({ platform: "pidesktop", sessionId: sessionKey });
  maybeQueueInitialRepoIndex(sessionKey, directory, cfg);

  const st = getSessionState(sessionKey);
  syncDirectoryState(st, directory);
  st.totalSteps += 1;

  const toolName = String(event?.toolName || event?.name || "").trim();
  const args = event?.input && typeof event.input === "object" ? event.input : {};
  if (!toolName) return undefined;

  if (shouldRunHook(cfg, "codeHints") && cfg.opencodeRetrieval?.searches && /^(grep|glob|shell|bash|find)$/i.test(toolName)) {
    const query = explorationQuery(toolName, args, directory);
    if (query && directory && isPathAllowed(directory).allowed) {
      const { pending, recent } = st.retrieval;
      const key = `${directory}\n${query}`;
      if (!pending.has(key) && Date.now() - (recent.get(key) || 0) > 60000) {
        if (pending.size >= 16) pending.delete(pending.keys().next().value);
        pending.set(
          key,
          retrieveContext(directory, query, st.retrieval, cfg, { platform: "pidesktop", sessionId: sessionKey }, "tool").catch(
            () => []
          )
        );
      }
    }
  }

  const baseDir = directory || process.cwd();
  const te = getTokenEfficiencyRules(cfg);
  if (te.isolateVisualAudits && /^(read|read_file|view_image)$/i.test(toolName)) {
    const rawImg = String(args.filePath || args.file_path || args.path || args.image_path || "").trim();
    if (/^view_image$/i.test(toolName) || isImageFilePath(rawImg)) {
      let target = "";
      if (rawImg) {
        const expanded = expandUser(rawImg);
        const abs = path.isAbsolute(expanded) ? expanded : path.resolve(baseDir, expanded);
        try {
          target = fs.realpathSync(abs);
        } catch {
          target = abs;
        }
      }
      if ((target && isPathAllowed(target).allowed) || (directory && isPathAllowed(directory).allowed)) {
        const key = target || "view_image";
        if (!st.visualWarned.has(key)) {
          st.visualWarned.add(key);
          if (st.visualWarned.size > 80) {
            st.visualWarned = new Set([...st.visualWarned].slice(-60));
          }
          const label = path.basename(target || "view_image");
          const repoId = computeRepoId(resolveRepoRoot(directory || path.dirname(target || process.cwd())));
          recordEvent({
            platform: "pidesktop",
            sessionId: sessionKey,
            repoId,
            event: "visual_audit_guard",
            tokensSavedEst: 1500,
            rawTokensEst: 1500,
            detail: label,
            ok: true,
          });
          return {
            block: true,
            reason: `Visual audit isolation is enabled: keep screenshots/images (${label}) out of this coding thread. Delegate visual inspection to a subagent or fresh thread and return text-only findings + file paths (retrying is allowed).`,
          };
        }
      }
      if (/^view_image$/i.test(toolName)) return undefined;
    }
  }

  let paths = [];
  let isBounded = false;
  let isBash = false;

  if (/^(read|read_file)$/i.test(toolName)) {
    const rg = getReadGuardPolicy(cfg, { isBash: false });
    if (!rg.active) return undefined;
    const rawFile = String(args.filePath || args.file_path || args.path || "").trim();
    if (!rawFile) return undefined;
    const expanded = expandUser(rawFile);
    paths = [path.isAbsolute(expanded) ? expanded : path.resolve(baseDir, expanded)];
    const offset = args.offset ?? args.startLine ?? args.start_line;
    const limit =
      args.limit ??
      (args.endLine !== undefined && offset !== undefined
        ? Number(args.endLine) - Number(offset) + 1
        : args.end_line !== undefined && offset !== undefined
          ? Number(args.end_line) - Number(offset) + 1
          : undefined);
    isBounded =
      offset !== undefined &&
      limit !== undefined &&
      Number(limit) > 0 &&
      (!rg.largeFileBlock || Number(limit) <= rg.largeFileMaxLines);
  } else if (/^(shell|bash)$/i.test(toolName)) {
    const rg = getReadGuardPolicy(cfg, { isBash: true });
    if (!rg.active) return undefined;
    const cmd = String(args.command || args.cmd || "").trim();
    paths = bashReadGuardPaths(cmd, baseDir);
    isBash = true;
  } else {
    return undefined;
  }

  const rg = getReadGuardPolicy(cfg, { isBash });
  if (!rg.active || !paths.length) return undefined;
  st.step += 1;
  const pendingReads = new Map();

  for (const filePath of paths) {
    let resolved;
    let stat;
    try {
      resolved = fs.realpathSync(filePath);
      stat = fs.statSync(resolved);
      if (!stat.isFile()) continue;
    } catch {
      continue;
    }
    if (!isPathAllowed(resolved).allowed) continue;

    const sha1 = getFileSha1(resolved);
    if (!isBounded && sha1) {
      const repoId = computeRepoId(resolveRepoRoot(directory || path.dirname(resolved)));
      const prev = st.reads.get(resolved);
      if (rg.duplicateReadBlock && prev && prev.sha1 === sha1 && st.step - prev.step <= rg.duplicateWindowSteps) {
        st.reads.delete(resolved);
        recordEvent({
          platform: "pidesktop",
          sessionId: sessionKey,
          repoId,
          event: isBash ? "bash_read_guard_dup" : "read_guard_dup",
          tokensSavedEst: Math.max(200, Math.round(stat.size / 4)),
          rawTokensEst: Math.max(200, Math.round(stat.size / 4)),
          detail: `${path.basename(resolved)} (unchanged since step ${prev.step})`,
          ok: true,
        });
        return {
          block: true,
          reason: `Blocked duplicate unchanged read of ${path.basename(resolved)} (unchanged since step ${prev.step}). Reuse prior output, pass offset+limit, or call get_symbol (retrying is allowed).`,
        };
      }

      if (rg.largeFileBlock && stat.size <= MAX_READ_BYTES) {
        const raw = fs.readFileSync(resolved);
        if (!raw.subarray(0, 8192).includes(0)) {
          const text = raw.toString("utf8");
          const lineCount = text.split(/\r?\n/).length;
          if (lineCount > rg.largeFileMaxLines) {
            const warnKey = `${resolved}:${sha1}`;
            if (!st.largeWarned.has(warnKey)) {
              st.largeWarned.add(warnKey);
              if (st.largeWarned.size > 80) {
                st.largeWarned = new Set([...st.largeWarned].slice(-60));
              }
              let skel = buildFileSkeleton(path.basename(resolved), text);
              if (skel.length > 1400 && skel.includes("## Symbols")) {
                skel = skel.slice(skel.indexOf("## Symbols"), skel.indexOf("## Symbols") + 1400);
              }
              recordEvent({
                platform: "pidesktop",
                sessionId: sessionKey,
                repoId,
                event: isBash ? "bash_read_guard_large" : "read_guard_large",
                tokensSavedEst: Math.round(text.length / 4),
                rawTokensEst: Math.round(text.length / 4),
                contextBytes: Buffer.byteLength(skel, "utf8"),
                detail: `${path.basename(resolved)} (${lineCount} lines -> skeleton)`,
                ok: true,
              });
              return {
                block: true,
                reason: `Large unbounded read (${lineCount} lines > ${rg.largeFileMaxLines}) of ${path.basename(resolved)}. Use offset+limit or call get_symbol / explore_code (retry once if full file is required):\n${skel}`,
              };
            }
          }
        }
      }

      pendingReads.set(resolved, { step: st.step, sha1 });
    }
  }

  for (const [key, value] of pendingReads) st.reads.set(key, value);
  if (st.reads.size > 80) {
    const kept = [...st.reads.entries()]
      .sort((a, b) => Number(a[1]?.step || 0) - Number(b[1]?.step || 0))
      .slice(-60);
    st.reads = new Map(kept);
  }

  return undefined;
}

async function handleToolResult(event, ctx) {
  try {
    const { sessionKey, directory } = resolveSessionContext(ctx);
    const cfg = loadEffectiveConfig({ platform: "pidesktop", sessionId: sessionKey });
    const toolName = String(event?.toolName || event?.name || "").trim();
    const args = event?.input && typeof event.input === "object" ? event.input : {};
    let nextContent = Array.isArray(event?.content) ? event.content : null;
    let contentChanged = false;

    if (shouldRunHook(cfg, "rtkRewrite") && /^(shell|bash)$/i.test(toolName) && nextContent) {
      const cmd = String(args.command || args.cmd || toolName);
      let bestRes = null;
      const mapped = nextContent.map((entry) => {
        if (!entry || typeof entry !== "object" || entry.type !== "text" || typeof entry.text !== "string") {
          return entry;
        }
        const res = compressCommandOutput(cmd, entry.text);
        if (!res?.compressed) return entry;
        contentChanged = true;
        if (!bestRes || Number(res.tokensSavedEst || 0) > Number(bestRes.tokensSavedEst || 0)) {
          bestRes = res;
        }
        return { ...entry, text: res.text };
      });
      if (contentChanged) {
        nextContent = mapped;
      }
      if (bestRes) {
        const repoId = directory ? computeRepoId(resolveRepoRoot(directory)) : "";
        recordEvent({
          platform: "pidesktop",
          sessionId: sessionKey,
          repoId,
          event: "rtk_compress",
          tokensSavedEst: bestRes.tokensSavedEst,
          rawTokensEst: Math.round(bestRes.rawChars / 4),
          detail: `${bestRes.mode}: ${cmd.slice(0, 48)} (${bestRes.rawChars} -> ${bestRes.outChars} chars)`,
          ok: true,
        });
      }
    }

    if (nextContent && !event?.isError && directory && isPathAllowed(directory).allowed) {
      const query = explorationQuery(toolName, args, directory);
      if (query) {
        const st = getSessionState(sessionKey);
        const state = st.retrieval;
        const key = `${directory}\n${query}`;
        const pending = state.pending.get(key);
        if (pending) {
          state.pending.delete(key);
          if (shouldRunHook(cfg, "codeHints")) {
            const blocks = await pending;
            if (state === st.retrieval && Array.isArray(blocks) && blocks.length) {
              state.recent.set(key, Date.now());
              if (state.recent.size > 64) state.recent.delete(state.recent.keys().next().value);
              for (const block of blocks) {
                if (block.keys.some((k) => state.seen.has(k))) continue;
                const note = `\n\n${block.text}`;
                nextContent = [...nextContent, { type: "text", text: note }];
                contentChanged = true;
                block.commit(note);
              }
            }
          }
        }
      }
    }

    if (shouldRunHook(cfg, "postEditIndex") && /^(edit|write|patch|apply_patch|multiedit)$/i.test(toolName)) {
      const baseDir = directory || process.cwd();
      const rawFile = String(args.filePath || args.file_path || args.path || "").trim();
      if (rawFile) {
        const expanded = expandUser(rawFile);
        const absPath = path.isAbsolute(expanded) ? expanded : path.resolve(baseDir, expanded);
        const repoRoot = resolveRepoRoot(directory || path.dirname(absPath));
        if (isPathAllowed(repoRoot).allowed && isPathAllowed(absPath).allowed) {
          spawnBgIndex("file", repoRoot, absPath, sessionKey);
        }
      } else if (baseDir) {
        const repoRoot = resolveRepoRoot(baseDir);
        if (isPathAllowed(repoRoot).allowed) {
          spawnBgIndex("repo", repoRoot, "", sessionKey);
        }
      }
    }

    if (contentChanged && nextContent) {
      return { content: nextContent };
    }
    return undefined;
  } catch {
    return undefined;
  }
}

async function handleBeforeAgentStart(event, ctx) {
  try {
    const { sessionKey, directory } = resolveSessionContext(ctx);
    touchActiveSession("pidesktop", sessionKey);
    const cfg = loadEffectiveConfig({ platform: "pidesktop", sessionId: sessionKey });
    if (!areRulesEnabled(cfg)) return undefined;

    const promptText = String(event?.prompt || "").trim();
    if (promptText.startsWith("/")) return undefined;
    if (!directory || !fs.existsSync(directory) || !isPathAllowed(directory).allowed) return undefined;

    const st = getSessionState(sessionKey);
    syncDirectoryState(st, directory);
    st.totalSteps += 1;

    maybeQueueInitialRepoIndex(sessionKey, directory, cfg);

    const meta = { platform: "pidesktop", sessionId: sessionKey };
    const reminders = [];
    const state = st.retrieval;
    const blocks = await retrieveContext(directory, promptText, state, cfg, meta);
    if (state !== st.retrieval) return undefined;
    for (const block of blocks) {
      reminders.push(block.text);
      block.commit(block.text);
    }

    const rulesBlock = formatTokenEfficiencyRules(cfg);
    if (rulesBlock && !st.efficiencyRulesSent) {
      st.efficiencyRulesSent = true;
      reminders.push(rulesBlock);
      const repoId = computeRepoId(resolveRepoRoot(directory));
      recordEvent({
        ...meta,
        repoId,
        event: "token_efficiency_rules",
        contextBytes: Buffer.byteLength(rulesBlock, "utf8"),
        detail: "token-efficiency rules",
        ok: true,
      });
    }

    const threshold = Number(cfg.handoffNudgeSteps || 120);
    if (
      shouldRunHook(cfg, "handoffNudge") &&
      st.totalSteps >= threshold &&
      (st.lastNudgeStep === 0 || st.totalSteps - st.lastNudgeStep >= 60)
    ) {
      st.lastNudgeStep = st.totalSteps;
      const repoId = computeRepoId(resolveRepoRoot(directory));
      recordEvent({
        ...meta,
        repoId,
        event: "handoff_nudge",
        detail: `step ${st.totalSteps}`,
        ok: true,
      });
      reminders.push(
        `[team-memory] Long session (${st.totalSteps} steps). Save a concise handoff via save_memory(kind="handoff") and start a fresh session to avoid quadratic context cost.`
      );
    }

    if (!reminders.length) return undefined;
    const base = typeof event?.systemPrompt === "string" ? event.systemPrompt : "";
    const addition = reminders.join("\n\n");
    return { systemPrompt: base ? `${base.replace(/\s+$/, "")}\n\n${addition}\n` : `${addition}\n` };
  } catch {
    return undefined;
  }
}

function resetSession(ctx) {
  const { sessionKey } = resolveSessionContext(ctx);
  const st = sessionStates.get(sessionKey);
  if (!st) return;
  st.reads.clear();
  st.largeWarned.clear();
  st.visualWarned.clear();
  st.efficiencyRulesSent = false;
  st.retrieval = retrievalState();
}

export default function piDesktopTeamMemory(pi) {
  if (!pi || typeof pi.on !== "function") return;

  pi.on("before_agent_start", async (event, ctx) => handleBeforeAgentStart(event, ctx));
  pi.on("tool_call", (event, ctx) => handleToolCall(event, ctx));
  pi.on("tool_result", async (event, ctx) => handleToolResult(event, ctx));
  pi.on("session_compact", (_event, ctx) => {
    resetSession(ctx);
  });
  pi.on("session_shutdown", (_event, ctx) => {
    const { sessionKey } = resolveSessionContext(ctx);
    sessionStates.delete(sessionKey);
  });
}
