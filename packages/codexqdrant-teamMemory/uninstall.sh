#!/usr/bin/env bash
set -euo pipefail

CODEX_HOME="${CODEX_HOME:-$HOME/.codex}"
PLUGIN_NAME="codexqdrant-teammemory"
PLUGIN_DIR_NAME="codexqdrant-teamMemory"
MARKETPLACE_NAME="local-qdrant-plugins"
TARGET_DIR="$CODEX_HOME/plugins/$PLUGIN_DIR_NAME"
MARKETPLACE_DIR="$CODEX_HOME/marketplaces/$MARKETPLACE_NAME"

if [ "${CODEX_SKIP_PLUGIN_CLI:-0}" != "1" ] && command -v codex >/dev/null 2>&1; then
  CODEX_HOME="$CODEX_HOME" codex plugin remove "${PLUGIN_NAME}@${MARKETPLACE_NAME}" >/dev/null 2>&1 || true
  CODEX_HOME="$CODEX_HOME" codex plugin marketplace remove "$MARKETPLACE_NAME" >/dev/null 2>&1 || true
fi

rm -rf "$TARGET_DIR" \
  "$MARKETPLACE_DIR" \
  "$CODEX_HOME/skills/qdrant-team-memory-handoff" \
  "$CODEX_HOME/skills/qdrant-team-memory-configure"

node -e '
const fs = require("fs");
const path = require("path");
const codexHome = process.argv[1];

const tomlPath = path.join(codexHome, "config.toml");
if (fs.existsSync(tomlPath)) {
  const beginToml = "# BEGIN codexqdrant-teamMemory";
  const endToml = "# END codexqdrant-teamMemory";
  let toml = fs.readFileSync(tomlPath, "utf8");
  toml = toml.replace(new RegExp(`\\n?${beginToml}[\\s\\S]*?${endToml}\\n?`, "g"), "\n").trimEnd();
  fs.writeFileSync(tomlPath, toml ? toml + "\n" : "", "utf8");
}

const hooksPath = path.join(codexHome, "hooks.json");
if (fs.existsSync(hooksPath)) {
  try {
    const obj = JSON.parse(fs.readFileSync(hooksPath, "utf8"));
    if (obj && obj.hooks && typeof obj.hooks === "object") {
      const isOurs = (g) =>
        Array.isArray(g?.hooks) &&
        g.hooks.some((h) => typeof h?.command === "string" && h.command.includes("codexqdrant-teamMemory"));
      for (const ev of Object.keys(obj.hooks)) {
        if (Array.isArray(obj.hooks[ev])) {
          obj.hooks[ev] = obj.hooks[ev].filter((g) => !isOurs(g));
          if (obj.hooks[ev].length === 0) delete obj.hooks[ev];
        }
      }
      fs.writeFileSync(hooksPath, JSON.stringify(obj, null, 2) + "\n", "utf8");
    }
  } catch {
    // ignore malformed hooks.json
  }
}

const agentsPath = path.join(codexHome, "AGENTS.md");
if (fs.existsSync(agentsPath)) {
  const beginMd = "<!-- BEGIN codexqdrant-teamMemory -->";
  const endMd = "<!-- END codexqdrant-teamMemory -->";
  let md = fs.readFileSync(agentsPath, "utf8");
  md = md.replace(new RegExp(`\\n?${beginMd}[\\s\\S]*?${endMd}\\n?`, "g"), "\n").trimEnd();
  fs.writeFileSync(agentsPath, md ? md + "\n" : "", "utf8");
}
' "$CODEX_HOME"

echo "Uninstalled codexqdrant-teamMemory from $CODEX_HOME."
