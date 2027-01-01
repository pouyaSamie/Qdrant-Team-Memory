#!/usr/bin/env bash
set -euo pipefail

PLUGIN_ID="local.qdrant-team-memory"
PI_AGENT_DIR="${PI_AGENT_DIR:-$HOME/.pi/agent}"
SKILLS_DIR="$PI_AGENT_DIR/skills"
AGENTS_MD="$PI_AGENT_DIR/AGENTS.md"

TARGET_HOMES=()
if [[ -n "${PI_DESKTOP_HOME:-}" ]]; then
  TARGET_HOMES+=("$PI_DESKTOP_HOME")
else
  [[ -d "$HOME/.pi-desktop" ]] && TARGET_HOMES+=("$HOME/.pi-desktop")
  [[ -d "$HOME/.pi-desktop-dev" ]] && TARGET_HOMES+=("$HOME/.pi-desktop-dev")
fi

for PI_HOME in "${TARGET_HOMES[@]}"; do
  INSTALL_DIR="$PI_HOME/plugins/installed/$PLUGIN_ID"
  REGISTRY_PATH="$PI_HOME/plugins/registry.json"

  if [[ -f "$REGISTRY_PATH" ]]; then
    cp "$REGISTRY_PATH" "$REGISTRY_PATH.bak.$(date +%Y%m%d%H%M%S)"
    node -e '
const fs = require("node:fs");
const regPath = process.argv[1];
const pluginId = process.argv[2];
try {
  const parsed = JSON.parse(fs.readFileSync(regPath, "utf8"));
  if (!Array.isArray(parsed)) process.exit(0);
  const next = parsed.filter((p) => !p || p.id !== pluginId);
  fs.writeFileSync(regPath, JSON.stringify(next, null, 2) + "\n", "utf8");
} catch {
  // leave untouched if malformed
}
' "$REGISTRY_PATH" "$PLUGIN_ID"
  fi

  rm -rf "$INSTALL_DIR"
done

rm -rf \
  "$SKILLS_DIR/qdrant-team-memory-explore" \
  "$SKILLS_DIR/qdrant-team-memory-handoff" \
  "$SKILLS_DIR/qdrant-team-memory-configure"

if [[ -f "$AGENTS_MD" ]]; then
  node -e '
const fs = require("node:fs");
const agentsPath = process.argv[1];
const START = "<!-- qdrant-team-memory:start -->";
const END = "<!-- qdrant-team-memory:end -->";
const text = fs.readFileSync(agentsPath, "utf8");
const startIdx = text.indexOf(START);
const endIdx = text.indexOf(END);
if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
  const before = text.slice(0, startIdx).trimEnd();
  const after = text.slice(endIdx + END.length).trimStart();
  const next = [before, after].filter(Boolean).join("\n\n");
  fs.writeFileSync(agentsPath, next ? next + "\n" : "", "utf8");
}
' "$AGENTS_MD"
fi

echo "Uninstalled pidesktopqdrant-teamMemory ($PLUGIN_ID)."
echo "Shared Qdrant config & allowlist in ~/.config/qdrant-team-memory were preserved."
