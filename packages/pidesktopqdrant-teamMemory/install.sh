#!/usr/bin/env bash
set -euo pipefail

SRC_DIR="$(cd "$(dirname "$0")" && pwd)"
PLUGIN_ID="local.qdrant-team-memory"
PI_AGENT_DIR="${PI_AGENT_DIR:-$HOME/.pi/agent}"
SKILLS_DIR="$PI_AGENT_DIR/skills"
AGENTS_MD="$PI_AGENT_DIR/AGENTS.md"
TM_CONFIG_DIR="${QDRANT_TEAM_MEMORY_CONFIG_DIR:-$HOME/.config/qdrant-team-memory}"

if ! command -v node >/dev/null 2>&1; then
  echo "Error: node (>=20) is required to run pidesktopqdrant-teamMemory." >&2
  exit 1
fi

# Resolve target PI-Desktop userData directories.
TARGET_HOMES=()
if [[ -n "${PI_DESKTOP_HOME:-}" ]]; then
  TARGET_HOMES+=("$PI_DESKTOP_HOME")
else
  [[ -d "$HOME/.pi-desktop" ]] && TARGET_HOMES+=("$HOME/.pi-desktop")
  [[ -d "$HOME/.pi-desktop-dev" ]] && TARGET_HOMES+=("$HOME/.pi-desktop-dev")
  if [[ ${#TARGET_HOMES[@]} -eq 0 ]]; then
    TARGET_HOMES+=("$HOME/.pi-desktop")
  fi
fi

INSTALLED_DIRS=()
for PI_HOME in "${TARGET_HOMES[@]}"; do
  PLUGINS_DIR="$PI_HOME/plugins"
  INSTALL_DIR="$PLUGINS_DIR/installed/$PLUGIN_ID"
  REGISTRY_PATH="$PLUGINS_DIR/registry.json"

  mkdir -p "$INSTALL_DIR" "$PLUGINS_DIR"
  rm -rf "$INSTALL_DIR/bin" "$INSTALL_DIR/core" "$INSTALL_DIR/src" "$INSTALL_DIR/skills" "$INSTALL_DIR/rules"
  cp -R "$SRC_DIR/bin" "$SRC_DIR/core" "$SRC_DIR/src" "$SRC_DIR/skills" "$SRC_DIR/rules" "$INSTALL_DIR/"
  cp "$SRC_DIR/manifest.json" "$SRC_DIR/package.json" "$SRC_DIR/main.cjs" "$SRC_DIR/LICENSE" "$SRC_DIR/README.md" "$INSTALL_DIR/"
  chmod +x "$INSTALL_DIR/bin/mcp-server.mjs" "$INSTALL_DIR/bin/mcp-server.sh" "$INSTALL_DIR/bin/config-ui.mjs" "$INSTALL_DIR/bin/bg-index.mjs"

  # Upsert plugin entry in PI-Desktop plugins/registry.json with backup.
  if [[ -f "$REGISTRY_PATH" ]]; then
    cp "$REGISTRY_PATH" "$REGISTRY_PATH.bak.$(date +%Y%m%d%H%M%S)"
  fi

  node -e '
const fs = require("node:fs");
const path = require("node:path");
const regPath = process.argv[1];
const installDir = process.argv[2];
const manifest = JSON.parse(fs.readFileSync(path.join(installDir, "manifest.json"), "utf8"));

let list = [];
if (fs.existsSync(regPath)) {
  try {
    const parsed = JSON.parse(fs.readFileSync(regPath, "utf8"));
    if (Array.isArray(parsed)) list = parsed;
  } catch (err) {
    console.error("Failed to parse existing " + regPath + ":", err.message);
    process.exit(1);
  }
}

const now = new Date().toISOString();
const prev = list.find((p) => p && p.id === manifest.id);
const capabilities = [];
if (Array.isArray(manifest.contributes?.agentExtensions) && manifest.contributes.agentExtensions.length) {
  capabilities.push("agentExtension");
}
if (Array.isArray(manifest.contributes?.skills) && manifest.contributes.skills.length) {
  capabilities.push("skills");
}
if (Array.isArray(manifest.contributes?.mcpServers) && manifest.contributes.mcpServers.length) {
  capabilities.push("mcp");
}

const entry = {
  id: manifest.id,
  name: manifest.name,
  version: manifest.version,
  enabled: prev ? Boolean(prev.enabled) : true,
  scope: prev?.scope || { mode: "global", projects: [] },
  source: "local",
  bundled: false,
  status: prev && !prev.enabled ? "disabled" : "ready",
  permissions: Array.isArray(manifest.permissions) ? manifest.permissions : [],
  path: installDir,
  capabilities,
  description: manifest.description || "",
  author: manifest.author || "",
  installedAt: prev?.installedAt || now,
  updatedAt: now,
  autoUpdate: false,
};

list = list.filter((p) => !p || p.id !== manifest.id);
list.push(entry);
fs.writeFileSync(regPath, JSON.stringify(list, null, 2) + "\n", "utf8");
' "$REGISTRY_PATH" "$INSTALL_DIR"

  INSTALLED_DIRS+=("$INSTALL_DIR")
done

# Install skills into ~/.pi/agent/skills/
mkdir -p "$SKILLS_DIR/qdrant-team-memory-explore" "$SKILLS_DIR/qdrant-team-memory-handoff" "$SKILLS_DIR/qdrant-team-memory-configure"
cp "$SRC_DIR/skills/qdrant-team-memory-explore.md" "$SKILLS_DIR/qdrant-team-memory-explore/SKILL.md"
cp "$SRC_DIR/skills/qdrant-team-memory-handoff.md" "$SKILLS_DIR/qdrant-team-memory-handoff/SKILL.md"
cp "$SRC_DIR/skills/qdrant-team-memory-configure.md" "$SKILLS_DIR/qdrant-team-memory-configure/SKILL.md"

# Merge marked rules block into ~/.pi/agent/AGENTS.md without clobbering user instructions.
mkdir -p "$PI_AGENT_DIR"
node -e '
const fs = require("node:fs");
const agentsPath = process.argv[1];
const rulesPath = process.argv[2];
const START = "<!-- qdrant-team-memory:start -->";
const END = "<!-- qdrant-team-memory:end -->";
const body = fs.readFileSync(rulesPath, "utf8").trim();
const block = `${START}\n${body}\n${END}`;
let existing = fs.existsSync(agentsPath) ? fs.readFileSync(agentsPath, "utf8") : "";
const startIdx = existing.indexOf(START);
const endIdx = existing.indexOf(END);
if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
  existing = existing.slice(0, startIdx).trimEnd() + (startIdx > 0 ? "\n\n" : "") + block + existing.slice(endIdx + END.length);
} else if (existing.trim()) {
  existing = existing.trimEnd() + "\n\n" + block + "\n";
} else {
  existing = block + "\n";
}
fs.writeFileSync(agentsPath, existing.endsWith("\n") ? existing : existing + "\n", "utf8");
' "$AGENTS_MD" "$SRC_DIR/rules/AGENTS.md"

# Ensure shared config directory & starter allow.txt exist without clobbering user config.
mkdir -p "$TM_CONFIG_DIR"
if [[ ! -f "$TM_CONFIG_DIR/config.json" ]]; then
  cat > "$TM_CONFIG_DIR/config.json" <<'JSON'
{
  "qdrantUrl": "http://127.0.0.1:6333",
  "qdrantApiKey": "",
  "codeCollection": "code_chunks",
  "memoryCollection": "team_memories",
  "embedProvider": "auto",
  "ollamaUrl": "http://127.0.0.1:11434",
  "ollamaModel": "bge-m3",
  "embedDim": 1024,
  "configUiPort": 8769,
  "handoffNudgeSteps": 120,
  "hooks": {
    "sessionBrief": true,
    "codeHints": true,
    "readGuard": true,
    "bashReadGuard": true,
    "postEditIndex": true,
    "rtkRewrite": true,
    "handoffNudge": true
  }
}
JSON
fi

if [[ ! -f "$TM_CONFIG_DIR/allow.txt" ]]; then
  cat > "$TM_CONFIG_DIR/allow.txt" <<'TXT'
# Add one absolute project folder or parent directory per line.
# Prefix a line with ! to exclude a subfolder.
# Example:
# ~/Projects
# !~/Projects/secrets
TXT
fi

FIRST_INSTALL_DIR="${INSTALLED_DIRS[0]}"

# Restart running Config Web UI daemon so upgrades serve fresh assets immediately.
if [[ "${PIDESKTOP_TM_NO_UI_SERVER:-0}" != "1" ]]; then
  if node "$FIRST_INSTALL_DIR/bin/config-ui.mjs" status >/dev/null 2>&1; then
    node "$FIRST_INSTALL_DIR/bin/config-ui.mjs" restart >/dev/null 2>&1 || true
  fi
fi

echo ""
echo "Installed pidesktopqdrant-teamMemory ($PLUGIN_ID) to:"
for D in "${INSTALLED_DIRS[@]}"; do
  echo "  - $D"
done
echo "Updated skills & rules: $SKILLS_DIR, $AGENTS_MD"
echo "Shared config: $TM_CONFIG_DIR/config.json"
echo ""
echo "Next steps:"
echo "  1. Restart PI-Desktop so it activates Qdrant Team Memory (check Plugins -> Installed)."
echo "  2. Open the Live Dashboard at http://127.0.0.1:8769 to manage Qdrant & allowlist folders."
echo ""
node "$FIRST_INSTALL_DIR/core/runtime.js" pidesktop || true
