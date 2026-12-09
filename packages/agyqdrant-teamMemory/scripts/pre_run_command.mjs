#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { loadConfig } from "../core/config.js";
import { recordEvent } from "../core/telemetry.js";

const UNSAFE_TOKENS = ["|", "||", ";", ">", "<", "$(", "`", "\n"];
const ALLOW_PREFIXES = [
  "git status",
  "git diff",
  "git log",
  "git show",
  "pytest",
  "vitest",
  "jest",
  "playwright",
  "tsc",
  "eslint",
  "ruff",
  "mypy",
  "cargo test",
  "cargo check",
  "cargo build",
  "npm --prefix",
  "npm test",
  "npm run test",
  "npm run typecheck",
  "npm run check",
  "npm run lint",
  "npm run build",
  "npx vitest",
  "npx playwright",
  "npx tsc",
  "npx eslint",
  "pnpm test",
  "docker ps",
  "docker logs",
];

function allow(overwriteCmd = null) {
  const out = { decision: "allow" };
  if (overwriteCmd) out.overwrite = { CommandLine: overwriteCmd };
  process.stdout.write(JSON.stringify(out) + "\n");
  process.exit(0);
}

function findRtk() {
  const pathDirs = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  for (const d of pathDirs) {
    const candidate = path.join(d, "rtk");
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      if (fs.statSync(candidate).isFile()) return candidate;
    } catch {
      // continue
    }
  }
  const local = path.join(os.homedir(), ".local", "bin", "rtk");
  try {
    fs.accessSync(local, fs.constants.X_OK);
    if (fs.statSync(local).isFile()) return local;
  } catch {
    // not installed
  }
  return null;
}

const SAFE_CD_RE = /^cd\s+[^;&|`$()<>]+$/;

function isSafeAllowlisted(cmd) {
  if (!cmd || cmd.includes("RTK_BYPASS=1")) return false;
  if (UNSAFE_TOKENS.some((t) => cmd.includes(t))) return false;
  const segments = cmd.split("&&").map((s) => s.trim());
  if (segments.some((s) => !s || s.startsWith("rtk "))) return false;
  let hasAllowed = false;
  for (const seg of segments) {
    const isAllowed = ALLOW_PREFIXES.some((p) => seg === p || seg.startsWith(p + " "));
    if (isAllowed) {
      hasAllowed = true;
      continue;
    }
    if (!SAFE_CD_RE.test(seg)) return false;
  }
  return hasAllowed;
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
    allow();
  }

  const cfg = loadConfig();
  if (!cfg.hooks.rtkRewrite) allow();

  const args = payload?.toolCall?.args || {};
  const cmd = String(args.CommandLine || "").trim();
  if (!isSafeAllowlisted(cmd)) allow();

  const rtkBin = findRtk();
  if (!rtkBin) allow();

  let rewritten = "";
  let status = 1;
  try {
    rewritten = execFileSync(rtkBin, ["rewrite", "--", cmd], {
      encoding: "utf8",
      timeout: 1000,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
    status = 0;
  } catch (err) {
    status = err?.status ?? 1;
    rewritten = String(err?.stdout || "").trim();
  }

  if ((status === 0 || status === 3) && rewritten.includes("rtk ") && rewritten !== cmd) {
    recordEvent({
      platform: "antigravity",
      sessionId: String(payload.conversationId || "default"),
      event: "rtk_rewrite",
      tokensSavedEst: 350,
      detail: `${cmd.slice(0, 60)} -> ${rewritten.slice(0, 60)}`,
      ok: true,
    });
    allow(rewritten);
  }
  allow();
}

main().catch(() => allow());
