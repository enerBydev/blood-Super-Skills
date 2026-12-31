#!/usr/bin/env bash
# BloodLang SuperSkill universal installer.
# Installs the Agent Skills (bloodlang*) into OpenCode / Claude Code / Codex /
# Cursor / generic agent dirs, links the `bloodlang` CLI, and prints MCP config.
# Safe by design: only manages symlinks/copies it created; never overwrites an
# existing non-symlink skill directory without --force.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SKILLS_SRC="$ROOT/skills"
BIN_DIR="${BLOODLANG_BIN_DIR:-$HOME/.local/bin}"

HARNESS="all"; SCOPE="global"; DO_BIN=1; DO_MCP=0; DO_CHECK=0; DO_UNINSTALL=0; FORCE=0
for arg in "$@"; do
  case "$arg" in
    --harness=*) HARNESS="${arg#*=}" ;;
    --harness) shift_next=1 ;;
    --global) SCOPE="global" ;;
    --project) SCOPE="project" ;;
    --bin) DO_BIN=1 ;;
    --no-bin) DO_BIN=0 ;;
    --mcp) DO_MCP=1 ;;
    --check) DO_CHECK=1 ;;
    --uninstall) DO_UNINSTALL=1 ;;
    --force) FORCE=1 ;;
    -h|--help)
      sed -n '2,20p' "$0"; exit 0 ;;
    *) if [ "${shift_next:-0}" = 1 ]; then HARNESS="$arg"; shift_next=0; fi ;;
  esac
done
# support `--harness opencode` (space form)
if [ "${1:-}" = "--harness" ] && [ -n "${2:-}" ]; then HARNESS="$2"; fi

log() { printf '\033[1;34m[bloodlang-install]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[warn]\033[0m %s\n' "$*" >&2; }
err() { printf '\033[1;31m[error]\033[0m %s\n' "$*" >&2; }

command -v node >/dev/null 2>&1 || { err "Node.js >=20 is required (node not found)."; exit 1; }
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
[ "$NODE_MAJOR" -ge 20 ] || { err "Node >=20 required, found $(node --version)"; exit 1; }

# harness -> skills target directory (Agent Skills standard layout)
target_for() {
  local h="$1"
  if [ "$SCOPE" = "project" ]; then
    case "$h" in
      opencode) echo "$PWD/.opencode/skills" ;;
      claude)   echo "$PWD/.claude/skills" ;;
      codex)    echo "$PWD/.codex/skills" ;;
      cursor)   echo "$PWD/.cursor/skills" ;;
      generic)  echo "$PWD/.agents/skills" ;;
    esac
  else
    case "$h" in
      opencode) echo "${XDG_CONFIG_HOME:-$HOME/.config}/opencode/skills" ;;
      claude)   echo "$HOME/.claude/skills" ;;
      codex)    echo "$HOME/.codex/skills" ;;
      cursor)   echo "$HOME/.cursor/skills" ;;
      generic)  echo "$HOME/.agents/skills" ;;
    esac
  fi
}

if [ "$HARNESS" = "all" ]; then HARNESS="opencode,claude,codex,cursor,generic"; fi
IFS=',' read -ra HARNESSES <<< "$HARNESS"

mapfile -t SKILL_DIRS < <(find "$SKILLS_SRC" -mindepth 1 -maxdepth 1 -type d -name 'bloodlang*' | sort)
[ "${#SKILL_DIRS[@]}" -ge 6 ] || { err "expected 6 bloodlang* skills in $SKILLS_SRC"; exit 1; }

install_one() {
  local src="$1" target_dir="$2" name; name="$(basename "$src")"
  mkdir -p "$target_dir"
  local dst="$target_dir/$name"
  if [ -L "$dst" ]; then
    local cur; cur="$(readlink "$dst")"
    if [ "$cur" = "$src" ]; then log "ok $name (already linked)"; return; fi
    rm -f "$dst"
  elif [ -e "$dst" ]; then
    if [ "$FORCE" = 1 ]; then rm -rf "$dst"; else
      warn "skip $dst (exists, not a symlink; use --force to replace)"; return; fi
  fi
  ln -s "$src" "$dst"
  log "linked $name -> $dst"
}

uninstall_one() {
  local target_dir="$1"
  local name="$2"
  local dst="$target_dir/$name"
  if [ -L "$dst" ]; then
    local cur
    cur="$(readlink "$dst")"
    if [ "$cur" = "$SKILLS_SRC/$name" ]; then
      rm -f "$dst"
      log "removed $dst"
    else
      warn "skip $dst (symlink not managed by this install: $cur)"
    fi
  fi
}

if [ "$DO_CHECK" = 1 ]; then
  log "Node $(node --version)"
  node "$ROOT/tools/cli.mjs" validate
  node "$ROOT/tools/cli.mjs" status
  exit 0
fi

if [ "$DO_UNINSTALL" = 1 ]; then
  for h in "${HARNESSES[@]}"; do
    td="$(target_for "$h")"
    for s in "${SKILL_DIRS[@]}"; do uninstall_one "$td" "$(basename "$s")"; done
  done
  if [ -L "$BIN_DIR/bloodlang" ]; then
    cur_bin="$(readlink "$BIN_DIR/bloodlang")"
    if [ "$cur_bin" = "$ROOT/tools/cli.mjs" ]; then
      rm -f "$BIN_DIR/bloodlang"
      log "removed $BIN_DIR/bloodlang"
    else
      warn "skip $BIN_DIR/bloodlang (symlink not managed by this install: $cur_bin)"
    fi
  fi
  log "uninstall complete (MCP config entries must be removed manually if added)"
  exit 0
fi

for h in "${HARNESSES[@]}"; do
  td="$(target_for "$h")"
  log "harness=$h scope=$SCOPE target=$td"
  for s in "${SKILL_DIRS[@]}"; do install_one "$s" "$td"; done
  # Cursor also gets the always-on rule file (project scope only)
  if [ "$h" = "cursor" ] && [ "$SCOPE" = "project" ]; then
    mkdir -p "$PWD/.cursor/rules"
    sed "s#__BLOOD_SKILL_ROOT__#$ROOT#g" "$ROOT/adapters/cursor/bloodlang.mdc" > "$PWD/.cursor/rules/bloodlang.mdc"
    log "wrote .cursor/rules/bloodlang.mdc"
  fi
done

if [ "$DO_BIN" = 1 ]; then
  mkdir -p "$BIN_DIR"
  ln -sf "$ROOT/tools/cli.mjs" "$BIN_DIR/bloodlang"
  chmod +x "$ROOT/tools/cli.mjs" "$ROOT/mcp/server.mjs"
  log "CLI linked: $BIN_DIR/bloodlang"
  case ":$PATH:" in *":$BIN_DIR:"*) ;; *) warn "$BIN_DIR is not on PATH; add: export PATH=\"$BIN_DIR:\$PATH\"" ;; esac
fi

# Render MCP snippets with the real absolute root.
MCP_OPCODE="$(sed "s#__BLOOD_SKILL_ROOT__#$ROOT#g" "$ROOT/adapters/opencode-mcp.json")"
MCP_CLAUDE="$(sed "s#__BLOOD_SKILL_ROOT__#$ROOT#g" "$ROOT/adapters/claude-mcp.json")"
MCP_CODEX="$(sed "s#__BLOOD_SKILL_ROOT__#$ROOT#g" "$ROOT/adapters/codex-config.toml.snippet")"

cat <<EOF

────────────────────────────────────────────────────────────────────────
 BloodLang SuperSkill installed.

 Verify:
   bloodlang status
   bloodlang search "ownership view" --scope guide
   bloodlang validate

 MCP server (zero-dep Node stdio): $ROOT/mcp/server.mjs
 Add it to your agent config:

 OpenCode (opencode.json -> mcp):
$MCP_OPCODE

 Claude Code (.mcp.json, or: claude mcp add bloodlang node $ROOT/mcp/server.mjs):
$MCP_CLAUDE

 Codex (~/.codex/config.toml):
$MCP_CODEX

 Universal agent instructions block: $ROOT/adapters/AGENTS.md
 To update knowledge later: bloodlang sync   (or run the CI workflow)
────────────────────────────────────────────────────────────────────────
EOF

if [ "$DO_MCP" = 1 ]; then
  log "Registering MCP server (opencode + codex config; claude via CLI if present)..."
  node "$ROOT/tools/register-mcp.mjs" opencode codex claude || warn "automatic MCP registration partially failed; use the snippets above"
fi