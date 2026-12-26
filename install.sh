#!/usr/bin/env bash
# Install the level-based project workflow into ~/.claude.
#
#   ./install.sh "<projects root>" [--force]
#
# <projects root> is the folder your L2/L3 projects live in, e.g. "$HOME/Projects" (Linux,
# macOS) or "D:/Code/Projects" (Windows). It replaces {{PROJECTS_ROOT}} in every installed file.
# Existing files are never overwritten unless you pass --force (CLAUDE.md files never are).
# Works in bash on Linux and macOS, and in Git Bash on Windows.

set -euo pipefail

ROOT="${1:-}"
FORCE="${2:-}"
if [[ -z "$ROOT" ]]; then
  echo "usage: ./install.sh \"<projects root>\" [--force]" >&2
  exit 1
fi
[[ "$ROOT" == "~" || "$ROOT" == "~/"* ]] && ROOT="$HOME${ROOT#\~}"   # a quoted ~ is not expanded
ROOT="${ROOT//\\//}"          # Windows backslashes -> forward slashes
ROOT="${ROOT%/}"
SRC="$(cd "$(dirname "$0")" && pwd)"
DEST="$HOME/.claude"
PLACEHOLDER='{{PROJECTS_ROOT}}'

installed=0; skipped=0

# copy <src> <dest>, filling in the projects root
put() {
  local src="$1" dest="$2" mode="${3:-normal}"
  if [[ -e "$dest" && ( "$FORCE" != "--force" || "$mode" == "never-overwrite" ) ]]; then
    echo "  skip (exists): $dest"; skipped=$((skipped + 1)); return 1
  fi
  mkdir -p "$(dirname "$dest")"
  local text
  text="$(cat "$src")"
  printf '%s\n' "${text//"$PLACEHOLDER"/$ROOT}" > "$dest"
  echo "  installed: $dest"; installed=$((installed + 1))
}

echo "Projects root: $ROOT"
mkdir -p "$ROOT"

echo "Skills, agents, templates, hook:"
while IFS= read -r -d '' f; do
  rel="${f#"$SRC"/}"
  put "$f" "$DEST/$rel" || true
done < <(find "$SRC/skills" "$SRC/agents" "$SRC/templates" "$SRC/hooks" -type f -print0)

echo "CLAUDE.md files (never overwritten):"
if ! put "$SRC/claude-md/global.CLAUDE.md" "$DEST/CLAUDE.md" never-overwrite; then
  put "$SRC/claude-md/global.CLAUDE.md" "$DEST/CLAUDE.np-example.md" || true
  echo "  -> merge $DEST/CLAUDE.np-example.md into your CLAUDE.md by hand"
fi
if ! put "$SRC/claude-md/projects-root.CLAUDE.md" "$ROOT/CLAUDE.md" never-overwrite; then
  put "$SRC/claude-md/projects-root.CLAUDE.md" "$ROOT/CLAUDE.np-example.md" || true
  echo "  -> merge $ROOT/CLAUDE.np-example.md into $ROOT/CLAUDE.md by hand"
fi

cat <<EOF

Done: $installed installed, $skipped skipped.

Optional hooks for $DEST/settings.json: shell guard (PreToolUse), HANDOFF.md loader
(SessionStart), break guard (UserPromptSubmit) and idle checkpoint (Stop and SessionEnd, keep both
or neither). Each one is optional: keep only those you want.

  "hooks": {
    "PreToolUse": [
      { "matcher": "Bash|PowerShell",
        "hooks": [ { "type": "command", "command": "node ~/.claude/hooks/bash-guard.js", "timeout": 10 } ] }
    ],
    "SessionStart": [
      { "matcher": "startup|clear",
        "hooks": [ { "type": "command", "command": "node ~/.claude/hooks/session-state.js load", "timeout": 10 } ] }
    ],
    "UserPromptSubmit": [
      { "hooks": [ { "type": "command", "command": "node ~/.claude/hooks/session-state.js guard", "timeout": 10 } ] }
    ],
    "Stop": [
      { "hooks": [ { "type": "command", "command": "node ~/.claude/hooks/session-state.js idle", "asyncRewake": true, "timeout": 3600 } ] }
    ],
    "SessionEnd": [
      { "hooks": [ { "type": "command", "command": "node ~/.claude/hooks/session-state.js idle-end", "timeout": 10 } ] }
    ]
  }

Next: fill in the *Environment* section of $ROOT/CLAUDE.md, then start a new
Claude Code session and run /np.
EOF
