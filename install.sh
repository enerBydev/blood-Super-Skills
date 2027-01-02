#!/usr/bin/env bash
# BloodLang SuperSkill universal installer.
# Installs the Agent Skills (bloodlang*) into OpenCode / Claude Code / Codex /
# Cursor / generic agent dirs, links the `bloodlang` CLI, and prints MCP config.
# Safe by design: only manages symlinks it created; never overwrites an
# existing non-symlink skill/binary or a foreign symlink without --force.
# No network access is performed.
set -euo pipefail

SCRIPT_PATH="${BASH_SOURCE[0]}"
# Resolve symlinked script files and directories portably: macOS/BSD readlink
# has no -f, so walk symlinks with POSIX readlink and `cd -P` instead.
if command -v readlink >/dev/null 2>&1; then
  resolved_path="$SCRIPT_PATH"
  while [ -L "$resolved_path" ]; do
    resolved_dir="$(cd -P "$(dirname "$resolved_path")" && pwd)"
    link_target="$(readlink "$resolved_path")"
    case "$link_target" in
      /*) resolved_path="$link_target" ;;
      *) resolved_path="$resolved_dir/$link_target" ;;
    esac
  done
  resolved_dir="$(cd -P "$(dirname "$resolved_path")" && pwd)"
  SCRIPT_PATH="$resolved_dir/$(basename "$resolved_path")"
fi
ROOT="$(cd -P "$(dirname "$SCRIPT_PATH")" && pwd)"
SKILLS_SRC="$ROOT/skills"

usage() {
  cat <<'EOF'
Usage: ./install.sh [options]

Installs the six bloodlang* Agent Skills as symlinks for each harness, links
the bloodlang CLI into BLOODLANG_BIN_DIR (default: $HOME/.local/bin), and
prints MCP configuration snippets. No network access is used.

Options:
  --harness <h>       Harness list: all (default) or comma-separated
                      opencode,claude,codex,cursor,generic
  --global            Install into user-level harness directories (default)
  --project           Install into ./.opencode, ./.claude, ./.codex, ./.cursor, ./.agents
  --bin               Link the bloodlang CLI (default)
  --no-bin            Skip linking the bloodlang CLI
  --mcp               Register MCP via tools/register-mcp.mjs (all four harnesses);
                      writes HOME configs, so it cannot be combined with --project
  --check             Run bundle validation and status, then exit
  --uninstall         Remove symlinks managed by this installer (idempotent)
  --force             Replace existing non-symlink skill dirs/binary when installing
  -h, --help          Show this help

Environment:
  HOME                Target home directory (required)
  XDG_CONFIG_HOME     Overrides $HOME/.config for OpenCode (default: $HOME/.config)
  BLOODLANG_BIN_DIR   CLI symlink directory (default: $HOME/.local/bin)

Exit codes: 0 ok, 1 runtime/validation failure, 2 usage error.
EOF
}

log() { printf '\033[1;34m[bloodlang-install]\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m[warn]\033[0m %s\n' "$*" >&2; }
err() { printf '\033[1;31m[error]\033[0m %s\n' "$*" >&2; }

HARNESS="all"; SCOPE="global"; DO_BIN=1; DO_MCP=0; DO_CHECK=0; DO_UNINSTALL=0; FORCE=0
while [ $# -gt 0 ]; do
  case "$1" in
    --harness=*) HARNESS="${1#*=}"; shift ;;
    --harness)
      if [ $# -lt 2 ]; then err "--harness requires a value"; exit 2; fi
      case "$2" in
        -*) err "--harness requires a value"; exit 2 ;;
      esac
      HARNESS="$2"; shift 2 ;;
    --global) SCOPE="global"; shift ;;
    --project) SCOPE="project"; shift ;;
    --bin) DO_BIN=1; shift ;;
    --no-bin) DO_BIN=0; shift ;;
    --mcp) DO_MCP=1; shift ;;
    --check) DO_CHECK=1; shift ;;
    --uninstall) DO_UNINSTALL=1; shift ;;
    --force) FORCE=1; shift ;;
    -h|--help) usage; exit 0 ;;
    --)
      shift
      if [ $# -gt 0 ]; then err "unexpected argument: $1"; exit 2; fi ;;
    -*)
      err "unknown flag: $1"
      usage >&2
      exit 2 ;;
    *)
      err "unexpected argument: $1"
      usage >&2
      exit 2 ;;
  esac
done

if [ "$SCOPE" = "project" ] && [ "$DO_MCP" = 1 ]; then
  err "--project cannot be combined with --mcp (MCP registration writes HOME configs)"
  exit 2
fi

if [ -z "${HOME:-}" ]; then
  err "HOME is not set"
  exit 2
fi
BIN_DIR="${BLOODLANG_BIN_DIR:-$HOME/.local/bin}"
XDG_CONFIG_BASE="${XDG_CONFIG_HOME:-$HOME/.config}"

command -v node >/dev/null 2>&1 || { err "Node.js >=20 is required (node not found)."; exit 1; }
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" -lt 20 ]; then err "Node >=20 required, found $(node --version)"; exit 1; fi

if [ "$HARNESS" = "all" ]; then HARNESS="opencode,claude,codex,cursor,generic"; fi
if [ -z "$HARNESS" ]; then err "invalid --harness: empty"; exit 2; fi
IFS=',' read -ra HARNESSES <<< "$HARNESS"
for h in "${HARNESSES[@]}"; do
  case "$h" in
    opencode|claude|codex|cursor|generic) ;;
    *) err "invalid harness: $h (expected all or comma-separated opencode,claude,codex,cursor,generic)"; exit 2 ;;
  esac
done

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
      opencode) echo "$XDG_CONFIG_BASE/opencode/skills" ;;
      claude)   echo "$HOME/.claude/skills" ;;
      codex)    echo "$HOME/.codex/skills" ;;
      cursor)   echo "$HOME/.cursor/skills" ;;
      generic)  echo "$HOME/.agents/skills" ;;
    esac
  fi
}

# Portable pre-bash-4 array fill (macOS system bash lacks the bash 4 builtin).
SKILL_DIRS=()
while IFS= read -r skill_dir; do
  if [ -n "$skill_dir" ]; then SKILL_DIRS+=("$skill_dir"); fi
done < <(find "$SKILLS_SRC" -mindepth 1 -maxdepth 1 -type d -name 'bloodlang*' | sort)
if [ "${#SKILL_DIRS[@]}" -lt 6 ]; then err "expected 6 bloodlang* skills in $SKILLS_SRC"; exit 1; fi

install_one() {
  local src="$1" target_dir="$2" name; name="$(basename "$src")"
  mkdir -p "$target_dir"
  local dst="$target_dir/$name"
  if [ -L "$dst" ]; then
    local cur; cur="$(readlink "$dst")"
    if [ "$cur" = "$src" ]; then log "ok $name (already linked)"; return; fi
    if [ "$FORCE" = 1 ]; then
      rm -f "$dst"
    else
      warn "skip $dst (symlink not managed by this install: $cur; use --force to replace)"
      return
    fi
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

install_bin() {
  mkdir -p "$BIN_DIR"
  local dst="$BIN_DIR/bloodlang"
  local target="$ROOT/tools/cli.mjs"
  if [ -L "$dst" ]; then
    local cur; cur="$(readlink "$dst")"
    if [ "$cur" = "$target" ]; then log "ok CLI (already linked)"; return; fi
    if [ "$FORCE" = 1 ]; then
      rm -f "$dst"
    else
      warn "skip $dst (symlink not managed by this install: $cur; use --force to replace)"
      return
    fi
  elif [ -e "$dst" ]; then
    if [ "$FORCE" = 1 ]; then rm -f "$dst"; else
      warn "skip $dst (exists, not a symlink; use --force to replace)"; return; fi
  fi
  ln -s "$target" "$dst"
  log "CLI linked: $dst"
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
  log "uninstall complete (MCP config entries must be removed manually if added; backups use .bak-bloodlang*)"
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
  install_bin
  chmod +x "$ROOT/tools/cli.mjs" "$ROOT/mcp/server.mjs" 2>/dev/null || true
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
   bloodlang doctor --json

 MCP server (zero-dep Node stdio): $ROOT/mcp/server.mjs
 Register it automatically (idempotent, backups .bak-bloodlang*, --dry-run):
   node $ROOT/tools/register-mcp.mjs opencode codex claude cursor

 OpenCode (opencode.json -> mcp):
$MCP_OPCODE

 Claude Code (~/.claude.json -> mcpServers.bloodlang):
$MCP_CLAUDE

 Codex (~/.codex/config.toml):
$MCP_CODEX

 Cursor (~/.cursor/mcp.json -> mcpServers.bloodlang):
   { "mcpServers": { "bloodlang": { "command": "node", "args": ["$ROOT/mcp/server.mjs"] } } }

 Universal agent instructions block: $ROOT/adapters/AGENTS.md
 To update knowledge later: bloodlang sync   (or run the CI workflow)
────────────────────────────────────────────────────────────────────────
EOF

if [ "$DO_MCP" = 1 ]; then
  log "Registering MCP server (opencode, codex, claude, cursor)..."
  if ! node "$ROOT/tools/register-mcp.mjs" opencode codex claude cursor; then
    warn "automatic MCP registration failed; skills/CLI installation remains, fix the config error above or use the snippets"
    exit 1
  fi
fi
