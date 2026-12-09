import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

import { buildFileSkeleton } from "./core/chunker.js";
import { ensureDefaultConfigExists, isPathAllowed, loadConfig } from "./core/config.js";
import { createApiHandler } from "./core/http-api.js";
import {
  computeRepoId,
  getRepoContext,
  getSymbol,
  indexFile,
  indexRepo,
  resolveRepoRoot,
  saveMemory,
  searchCode,
  searchMemory,
} from "./core/store.js";
import { recordEvent } from "./core/telemetry.js";

export const name = "dshqdrant-teamMemory";
export const inject = ["tools"];

const API_PREFIX = "/api/dshqdrant-teammemory";
const READ_WINDOW = 12;
const LARGE_LINE_THRESHOLD = 400;

function toLosslessJson(value) {
  return JSON.parse(JSON.stringify(value ?? {}));
}

function sessionMeta(exec) {
  const sid = String(exec?.agent?.session?.id || exec?.sessionId || "dsh-session");
  return { platform: "dsh", sessionId: sid };
}

function makeTool({ toolName, description, parameters, concurrencySafe = true, run }) {
  return {
    name: toolName,
    description,
    parameters,
    output: {
      schema: { type: "object" },
      render(_args, value) {
        return [{ type: "text", text: JSON.stringify(value, null, 2) }];
      },
    },
    isConcurrencySafe: () => concurrencySafe,
    async execute(args, exec) {
      const res = await run(args || {}, sessionMeta(exec));
      return toLosslessJson(res);
    },
  };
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

export function apply(ctx) {
  ensureDefaultConfigExists();

  const tools = [
    makeTool({
      toolName: "team_memory_get_repo_context",
      description:
        "Return compact repo map, git branch/recent commits, and up to 5 active team memories for repo_path.",
      parameters: {
        type: "object",
        properties: {
          repo_path: { type: "string", description: "Absolute repository or workspace directory path." },
        },
        required: ["repo_path"],
      },
      run: async ({ repo_path }, meta) => getRepoContext(repo_path, loadConfig(), meta),
    }),
    makeTool({
      toolName: "team_memory_search_code",
      description:
        "Semantic AST symbol search in Qdrant returning matching functions/classes and line ranges.",
      parameters: {
        type: "object",
        properties: {
          repo_path: { type: "string", description: "Absolute repository directory path." },
          query: { type: "string", description: "Semantic code search query." },
          top_k: { type: "number", description: "Max hits (default 5)." },
        },
        required: ["repo_path", "query"],
      },
      run: async ({ repo_path, query, top_k }, meta) =>
        searchCode(repo_path, query, top_k ?? 5, loadConfig(), meta),
    }),
    makeTool({
      toolName: "team_memory_get_symbol",
      description:
        "Read a file's compact AST skeleton (if symbol_name omitted) or a single symbol's numbered lines.",
      parameters: {
        type: "object",
        properties: {
          repo_path: { type: "string", description: "Absolute repository directory path." },
          file_path: { type: "string", description: "File path relative to repo_path or absolute." },
          symbol_name: { type: "string", description: "Optional symbol name to extract." },
        },
        required: ["repo_path", "file_path"],
      },
      run: async ({ repo_path, file_path, symbol_name }, meta) =>
        getSymbol(repo_path, file_path, symbol_name || "", meta),
    }),
    makeTool({
      toolName: "team_memory_index_repo",
      description:
        "Incrementally index changed files (SHA-1 diff) into the Qdrant AST vector collection (respects allowlist).",
      parameters: {
        type: "object",
        properties: {
          repo_path: { type: "string", description: "Absolute repository directory path." },
        },
        required: ["repo_path"],
      },
      concurrencySafe: false,
      run: async ({ repo_path }, meta) => indexRepo(repo_path, loadConfig(), meta),
    }),
    makeTool({
      toolName: "team_memory_search_memory",
      description:
        "Search persistent team decisions, rejected approaches, gotchas, architecture notes, and handoffs in Qdrant.",
      parameters: {
        type: "object",
        properties: {
          repo_path: { type: "string", description: "Absolute repository directory path." },
          query: { type: "string", description: "Semantic memory search query." },
          kind: {
            type: "string",
            description: "Optional filter: decision|rejected_approach|gotcha|handoff|architecture",
          },
          top_k: { type: "number", description: "Max hits (default 5)." },
        },
        required: ["repo_path", "query"],
      },
      run: async ({ repo_path, query, kind, top_k }, meta) =>
        searchMemory(
          { repoPath: repo_path, query, kind: kind || "", topK: top_k ?? 5 },
          loadConfig(),
          meta
        ),
    }),
    makeTool({
      toolName: "team_memory_save_memory",
      description:
        "Save a concise durable memory (1-3 factual sentences) into Qdrant for cross-session persistence.",
      parameters: {
        type: "object",
        properties: {
          repo_path: { type: "string", description: "Absolute repository directory path." },
          content: { type: "string", description: "Concise 1-3 factual sentence memory." },
          kind: {
            type: "string",
            description: "One of: decision, rejected_approach, gotcha, handoff, architecture",
          },
          branch: { type: "string", description: "Optional git branch override." },
          supersedes_id: { type: "string", description: "Optional prior memory ID to deactivate." },
        },
        required: ["repo_path", "content", "kind"],
      },
      concurrencySafe: false,
      run: async ({ repo_path, content, kind, branch, supersedes_id }, meta) =>
        saveMemory(
          {
            repoPath: repo_path,
            content,
            kind,
            branch: branch || "",
            supersedesId: supersedes_id || "",
          },
          loadConfig(),
          meta
        ),
    }),
  ];

  for (const toolDef of tools) {
    ctx.tools.register(toolDef);
  }

  // System prompt guidance
  ctx.inject(["systemPrompt"], (scoped) => {
    const order =
      typeof scoped.systemPrompt.getSectionOrder === "function"
        ? scoped.systemPrompt.getSectionOrder("MCP_SERVERS")
        : 500;
    scoped.systemPrompt.section({
      name: "dshqdrant-teamMemory",
      order,
      interpolate: false,
      text: () => {
        const cfg = loadConfig();
        if (!cfg.hooks.sessionBrief) return "";
        return [
          "[dshqdrant-teamMemory]",
          "- Before reading large files or re-exploring a repo, call `team_memory_get_repo_context` or `team_memory_search_code` + `team_memory_get_symbol`.",
          "- Search past choices with `team_memory_search_memory` and persist key decisions, gotchas, or session handoffs (1-3 factual sentences) via `team_memory_save_memory`.",
        ].join("\n");
      },
    });
  });

  // Read Guard hook: block duplicate unchanged reads & oversized unbounded reads on first attempt
  const sessionReads = new Map();
  ctx.tools.guard((execution) => {
    try {
      const cfg = loadConfig();
      if (!cfg.hooks.readGuard) return undefined;
      if (execution?.name !== "read") return undefined;

      const args = execution?.args || {};
      const filePath = String(args.file_path || args.path || "").trim();
      if (!filePath || !fs.existsSync(filePath)) return undefined;
      if (!isPathAllowed(filePath).allowed) return undefined;

      const sessKey = String(execution?.agent?.session?.id || execution?.sessionId || "dsh-session");
      let st = sessionReads.get(sessKey);
      if (!st) {
        if (sessionReads.size >= 50) {
          const oldestKey = sessionReads.keys().next().value;
          if (oldestKey !== undefined) sessionReads.delete(oldestKey);
        }
        st = { step: 0, reads: new Map(), largeWarned: new Set() };
        sessionReads.set(sessKey, st);
      }
      st.step += 1;

      const offset = args.offset;
      const limit = args.limit;
      const isBounded = offset !== undefined && limit !== undefined && Number(limit) > 0;
      const sha1 = getFileSha1(filePath);

      if (!isBounded && sha1) {
        const workspaceHint =
          String(
            execution?.agent?.session?.cwd ||
              execution?.cwd ||
              execution?.workspace ||
              ""
          ).trim() || path.dirname(filePath);
        const repoId = computeRepoId(resolveRepoRoot(workspaceHint));
        const stat = fs.statSync(filePath);
        const prev = st.reads.get(filePath);
        if (prev && prev.sha1 === sha1 && st.step - prev.step <= READ_WINDOW) {
          recordEvent({
            platform: "dsh",
            sessionId: sessKey,
            repoId,
            event: "read_guard_dup",
            tokensSavedEst: Math.max(200, Math.round(stat.size / 4)),
            detail: `${path.basename(filePath)} (unchanged since step ${prev.step})`,
            ok: true,
          });
          return `Blocked duplicate full read of ${path.basename(filePath)} (unchanged since step ${prev.step}). Reuse the prior read output, pass offset+limit, or use team_memory_get_symbol.`;
        }

        if (stat.isFile() && stat.size <= 512_000) {
          const raw = fs.readFileSync(filePath);
          if (!raw.subarray(0, 4096).includes(0)) {
            const text = raw.toString("utf8");
            const lineCount = text.split(/\r?\n/).length;
            if (lineCount > LARGE_LINE_THRESHOLD) {
              const warnKey = `${filePath}:${sha1}`;
              if (!st.largeWarned.has(warnKey)) {
                st.largeWarned.add(warnKey);
                if (st.largeWarned.size > 80) {
                  st.largeWarned = new Set([...st.largeWarned].slice(-60));
                }
                let skel = buildFileSkeleton(path.basename(filePath), text);
                if (skel.length > 1400 && skel.includes("## Symbols")) {
                  skel = skel.slice(skel.indexOf("## Symbols"), skel.indexOf("## Symbols") + 1400);
                }
                recordEvent({
                  platform: "dsh",
                  sessionId: sessKey,
                  repoId,
                  event: "read_guard_large",
                  tokensSavedEst: Math.max(250, Math.round((text.length - skel.length) / 4)),
                  detail: `${path.basename(filePath)} (${lineCount} lines -> skeleton)`,
                  ok: true,
                });
                return `File ${path.basename(filePath)} has ${lineCount} lines (>400). Use offset+limit or team_memory_get_symbol instead, or retry once if a full read is strictly required.\n${skel}`;
              }
            }
          }
        }
        st.reads.set(filePath, { step: st.step, sha1 });
        if (st.reads.size > 80) {
          const kept = [...st.reads.entries()]
            .sort((a, b) => Number(a[1]?.step || 0) - Number(b[1]?.step || 0))
            .slice(-60);
          st.reads = new Map(kept);
        }
      }
    } catch {
      // Fail open on guard errors
    }
    return undefined;
  });

  // Post-Edit incremental Qdrant indexing hook
  ctx.on("tools/post-execute", async (execution, _args, next) => {
    const result = await next();
    try {
      const cfg = loadConfig();
      if (!cfg.hooks.postEditIndex) return result;
      const toolName = String(execution?.name || "");
      if (toolName !== "edit" && toolName !== "write") return result;
      const filePath = String(execution?.args?.file_path || execution?.args?.path || "").trim();
      if (!filePath) return result;
      if (!isPathAllowed(filePath).allowed) return result;
      const meta = sessionMeta(execution);
      const repoPath =
        String(
          execution?.agent?.session?.cwd ||
            execution?.cwd ||
            execution?.workspace ||
            ""
        ).trim() || path.dirname(filePath);
      void indexFile(repoPath, filePath, cfg, meta).catch(() => {});
    } catch {
      // Fail open
    }
    return result;
  });

  // Web Configuration UI API mounted on DSH webServer
  ctx.inject(["webServer"], (scoped) => {
    const server = scoped.webServer;
    const apiHandler = createApiHandler({
      apiPrefix: API_PREFIX,
      uiTitle: "dshqdrant-teamMemory",
    });

    async function handler(req, res) {
      const conn = typeof ctx.get === "function" ? ctx.get("connection") : undefined;
      if (conn && typeof conn.admit === "function") {
        const admission = conn.admit(req);
        if (admission && typeof admission === "object" && admission.rejection !== undefined) {
          res.writeHead(admission.rejection, { "content-type": "application/json; charset=utf-8" });
          res.end(JSON.stringify({ error: "unauthorized" }));
          return;
        }
      }
      await apiHandler(req, res);
    }

    scoped.effect(
      () => server.register({ kind: "prefix", path: API_PREFIX, handler }),
      "dshqdrant-teamMemory: web api"
    );
  });
}
