#!/usr/bin/env bash
# Install tests: run install.sh against throwaway HOME directories. bash 3.2 safe.
set -u
REPO="$(cd "$(dirname "$0")/.." && pwd)"
BASE="$(mktemp -d)"
trap 'rm -rf "$BASE"' EXIT

echo "bash version: $BASH_VERSION"
failed=0
n=0
pass() { echo "PASS: $1"; }
fail() { echo "FAIL: $1 - $2"; failed=$((failed + 1)); }

# fresh: sets HOME_T to an empty home and ROOT_T to a projects root, both inside $BASE
fresh() {
  n=$((n + 1))
  HOME_T="$BASE/case$n/home"
  ROOT_T="$BASE/case$n/Projects"
  mkdir -p "$HOME_T"
}
run_install() { # output goes to $BASE/out
  HOME="$HOME_T" "${BASH:-bash}" "$REPO/install.sh" "$@" > "$BASE/out" 2>&1
}
repo_files() {
  (cd "$REPO" && find skills agents templates hooks -type f | sort)
}
snapshot() { # path + checksum of every file under the current case directory
  (cd "$BASE/case$n" && find . -type f | sort | while IFS= read -r f; do
    printf '%s %s\n' "$f" "$(cksum < "$f")"
  done)
}

# (a) normal install
name="(a) normal install"
fresh
if ! run_install "$ROOT_T"; then
  fail "$name" "exit code non-zero: $(tail -n 3 "$BASE/out" | tr '\n' ' ')"
else
  msg=""
  [ -f "$HOME_T/.claude/CLAUDE.md" ] || msg="$msg missing ~/.claude/CLAUDE.md;"
  [ -f "$ROOT_T/CLAUDE.md" ] || msg="$msg missing root CLAUDE.md;"
  for f in $(repo_files); do
    [ -f "$HOME_T/.claude/$f" ] || msg="$msg missing $f;"
  done
  left="$(grep -rlF '{{PROJECTS_ROOT}}' "$HOME_T" "$ROOT_T" 2>/dev/null | tr '\n' ' ')"
  [ -z "$left" ] || msg="$msg placeholder left in: $left;"
  grep -qF "$ROOT_T" "$HOME_T/.claude/CLAUDE.md" 2>/dev/null || msg="$msg root path not in global CLAUDE.md;"
  if [ -z "$msg" ]; then pass "$name"; else fail "$name" "$msg"; fi
fi

# (b) re-run changes nothing. The first re-run may only add the two CLAUDE.np-example.md
# files (install.sh writes them when CLAUDE.md already exists); the next re-run installs 0.
name="(b) re-run is a no-op"
before="$(snapshot)"
if ! run_install "$ROOT_T"; then
  fail "$name" "exit code non-zero"
else
  after="$(snapshot)"
  changed="$(printf '%s\n%s\n' "$before" "$after" | sort | uniq -u | grep -v 'CLAUDE\.np-example\.md' || true)"
  if [ -n "$changed" ]; then
    fail "$name" "files changed on re-run: $changed"
  elif ! run_install "$ROOT_T"; then
    fail "$name" "second re-run: exit code non-zero"
  elif [ "$(snapshot)" != "$after" ]; then
    fail "$name" "second re-run changed files"
  elif ! grep -q 'Done: 0 installed' "$BASE/out"; then
    fail "$name" "expected 'Done: 0 installed' on second re-run, got: $(grep Done "$BASE/out")"
  else
    pass "$name"
  fi
fi

# (c) an existing CLAUDE.md is kept
name="(c) existing CLAUDE.md kept"
fresh
mkdir -p "$HOME_T/.claude"
printf 'my own rules\n' > "$HOME_T/.claude/CLAUDE.md"
if ! run_install "$ROOT_T"; then
  fail "$name" "exit code non-zero"
else
  msg=""
  [ "$(cat "$HOME_T/.claude/CLAUDE.md")" = "my own rules" ] || msg="$msg CLAUDE.md was changed;"
  [ -f "$HOME_T/.claude/CLAUDE.np-example.md" ] || msg="$msg CLAUDE.np-example.md not created;"
  if [ -z "$msg" ]; then pass "$name"; else fail "$name" "$msg"; fi
fi

# (d) a literal ~ root resolves to $HOME
name="(d) literal ~/P root"
fresh
if ! run_install '~/P'; then
  fail "$name" "exit code non-zero"
else
  msg=""
  [ -f "$HOME_T/P/CLAUDE.md" ] || msg="$msg \$HOME/P/CLAUDE.md missing;"
  if [ -z "$msg" ]; then pass "$name"; else fail "$name" "$msg"; fi
fi

# (e) a root with a space in its name
name="(e) root with a space"
fresh
ROOT_T="$BASE/case$n/My Projects"
if ! run_install "$ROOT_T"; then
  fail "$name" "exit code non-zero"
else
  msg=""
  [ -f "$ROOT_T/CLAUDE.md" ] || msg="$msg root CLAUDE.md missing;"
  grep -qF "$ROOT_T" "$HOME_T/.claude/CLAUDE.md" 2>/dev/null || msg="$msg root path not in global CLAUDE.md;"
  if [ -z "$msg" ]; then pass "$name"; else fail "$name" "$msg"; fi
fi

# (f) read-only agents deny the file-editing tools in their frontmatter
name="(f) read-only agents disallow Edit and Write"
fresh
if ! run_install "$ROOT_T"; then
  fail "$name" "exit code non-zero"
else
  msg=""
  for agent in code-reviewer regression-tester; do
    f="$HOME_T/.claude/agents/$agent.md"
    # frontmatter = lines between the first two '---' lines
    line=$(awk '/^---[[:space:]]*$/ { c++; next } c == 1 && /^disallowedTools:/ { print; exit }' "$f" 2>/dev/null)
    # strip the key, split on commas, trim: whole list items, padded with spaces
    items=" $(printf '%s' "${line#disallowedTools:}" | tr ',\t\r' '   ' | tr -s ' ') "
    case "$items" in
      *" Edit "*) ;;
      *) msg="$msg $agent: disallowedTools missing Edit;" ;;
    esac
    case "$items" in
      *" Write "*) ;;
      *) msg="$msg $agent: disallowedTools missing Write;" ;;
    esac
  done
  if [ -z "$msg" ]; then pass "$name"; else fail "$name" "$msg"; fi
fi

# (g) the printed settings.json snippet is valid JSON, wires exactly these hooks, all installed
name="(g) settings snippet wires exactly the installed hooks"
want='PreToolUse :: Bash|PowerShell :: command :: node ~/.claude/hooks/bash-guard.js
SessionStart :: startup|clear :: command :: node ~/.claude/hooks/session-state.js load
UserPromptSubmit :: - :: command :: node ~/.claude/hooks/session-state.js guard'
fresh
if ! run_install "$ROOT_T"; then
  fail "$name" "exit code non-zero"
else
  msg=""
  snippet="$(awk '/^  "hooks": \{/ { p = 1 } p { print } p && /^  \}/ { exit }' "$BASE/out")"
  if ! got="$(printf '{\n%s\n}\n' "$snippet" | node -e '
    const s = JSON.parse(require("fs").readFileSync(0, "utf8"));
    const lines = [];
    for (const [event, groups] of Object.entries(s.hooks))
      for (const g of groups)
        for (const h of g.hooks) lines.push([event, g.matcher || "-", h.type, h.command].join(" :: "));
    console.log(lines.sort().join("\n"));
  ' 2>"$BASE/err")"; then
    msg="$msg snippet is not valid: $(grep -m 1 Error "$BASE/err");"
  else
    got="$(printf '%s' "$got" | tr -d '\r')"
    [ "$got" = "$want" ] || msg="$msg unexpected hooks: $(printf '%s' "$got" | tr '\n' ';')"
    for f in $(printf '%s\n' "$got" | sed -n 's|.*~/\.claude/hooks/\([^ ]*\.js\).*|\1|p'); do
      [ -f "$HOME_T/.claude/hooks/$f" ] || msg="$msg snippet names missing hooks/$f;"
    done
  fi
  if [ -z "$msg" ]; then pass "$name"; else fail "$name" "$msg"; fi
fi

if [ "$failed" -ne 0 ]; then
  echo "install tests: $failed failed"
  exit 1
fi
echo "install tests: all passed"
