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
SessionEnd :: - :: command :: node ~/.claude/hooks/session-state.js idle-end :: timeout=10
SessionStart :: startup|clear :: command :: node ~/.claude/hooks/session-state.js load
Stop :: - :: command :: node ~/.claude/hooks/session-state.js idle :: asyncRewake=true :: timeout=3600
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
        for (const h of g.hooks) {
          const line = [event, g.matcher || "-", h.type, h.command];
          if (event === "Stop") line.push("asyncRewake=" + JSON.stringify(h.asyncRewake));
          if (event === "Stop" || event === "SessionEnd") line.push("timeout=" + h.timeout);
          lines.push(line.join(" :: "));
        }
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

# Load-time commands of a skill (inline !`...` and ```! blocks) run while the skill loads. One that
# reaches outside the current folder needs approval and aborts the skill, so none may.

# load_commands FILE: prints every load-time command, one per line (blocks: one per block line).
# As in Claude Code, an inline opener counts only at the start of a line or after whitespace. A
# command may wrap over lines; its lines are joined. One that never closes is printed as
# "never closed: ...".
load_commands() {
  awk '
    function emit(c) { if (c ~ /[^[:space:]]/) print c }
    # inline commands in s; prev is the character before s, empty at the start of a line
    function scan(s, prev,    i, j, before) {
      while ((i = index(s, "!`")) > 0) {
        before = i > 1 ? substr(s, i - 1, 1) : prev
        s = substr(s, i + 2)
        # not an opener: skip it, so it cannot swallow the next one
        if (before != "" && before !~ /[[:space:]]/) { prev = "`"; continue }
        j = index(s, "`")
        if (j == 0) { wrapped = 1; buf = s; return }
        emit(substr(s, 1, j - 1))
        s = substr(s, j + 1)
        prev = "`"
      }
    }
    { sub(/\r$/, "") }
    block {
      i = index($0, "```")
      if (i) { emit(substr($0, 1, i - 1)); block = 0 } else emit($0)
      next
    }
    index($0, "```!") {
      if (wrapped) { emit(buf); wrapped = 0 }
      s = substr($0, index($0, "```!") + 4)
      j = index(s, "```")
      if (j) emit(substr(s, 1, j - 1)); else { emit(s); block = 1 }
      next
    }
    wrapped {
      j = index($0, "`")
      if (j == 0) { buf = buf " " $0; next }
      emit(buf " " substr($0, 1, j - 1))
      wrapped = 0
      scan(substr($0, j + 1), "`")
      next
    }
    { scan($0, "") }
    END { if (wrapped) print "never closed: " buf }
  ' "$1"
}

# reaching_out FILE: prints "rule :: command" for every load-time command that leaves the folder.
# One awk for all deny rules: a process per rule and command is very slow on Windows.
# In the absolute-path rule, \042 and \047 are the double and single quote.
# Fails if either awk fails (pipefail, in a subshell). "next" stays out of deny: BSD awk rejects it
# inside a function.
reaching_out() (
  set -o pipefail
  load_commands "$1" | awk '
    function deny(rule) { print rule " :: " $0 }
    {
      c = " " $0 " "
      gsub(/\/dev\/null[^[:alnum:]_.\/-]/, " ", c)   # /dev/null is allowed
    }
    /^never closed: / { deny("unterminated"); next }
    c ~ /~/ { deny("tilde"); next }
    c ~ /[$][{]?HOME/ { deny("HOME"); next }
    c ~ /[{][{]PROJECTS_ROOT[}][}]/ { deny("projects root"); next }
    c ~ /[.][.]/ { deny("parent folder"); next }
    c ~ /(^|[^[:alnum:]_.-])cd([^[:alnum:]_.-]|$)/ { deny("cd"); next }
    c ~ /(^|[[:space:]\042\047=<>(;|&,{])\// { deny("absolute path"); next }
    c ~ /(^|[^[:alnum:]])[A-Za-z]:[\/\\]/ { deny("drive path"); next }
  '
)

# (h) no skill has a load-time command that reaches outside the current folder
name="(h) load-time commands stay in the current folder"
msg=""
for f in "$REPO"/skills/*/SKILL.md; do
  skill="$(basename "$(dirname "$f")")"
  bad="$(reaching_out "$f")" || msg="$msg
  skill $skill: the checker failed"
  [ -z "$bad" ] || msg="$msg
  skill $skill: $(printf '%s' "$bad" | tr '\n' ';')"
done
if [ -z "$msg" ]; then pass "$name"; else fail "$name" "$msg"; fi

# (i) (h) is not vacuous: the load-time commands of these skills are found
name="(i) load-time commands are found in np, npp, npa"
msg=""
for skill in np npp npa; do
  count="$(load_commands "$REPO/skills/$skill/SKILL.md" | grep -c .)"
  [ "$count" -gt 0 ] || msg="$msg none found in $skill;"
done
if [ -z "$msg" ]; then pass "$name"; else fail "$name" "$msg"; fi

# (j) the checker rejects a bad sample of every deny rule, in both syntaxes
name="(j) checker rejects commands that leave the folder"
cat > "$BASE/bad" <<'EOF'
cat ~/notes
ls "$HOME"
ls ${HOME}
ls "{{PROJECTS_ROOT}}"
cat ../notes
cd sub && ls
cat /etc/hosts
ls "/srv"
git --git-dir=/srv/repo status
cat /dev/nullx
cat C:/notes
type d:\notes
EOF
# inline: each one second on its line, after a good command
while IFS= read -r bad; do
  printf -- '- a: !`pwd` - b: !`%s`\n' "$bad"
done < "$BASE/bad" > "$BASE/inline.md"
# fenced block, indented as in a list item
{ printf '   ```!\n   pwd\n'; sed 's/^/   /' "$BASE/bad"; printf '   ```\n'; } > "$BASE/block.md"
nl='
'
inline="$nl$(reaching_out "$BASE/inline.md")$nl"
block="$nl$(reaching_out "$BASE/block.md")$nl"
msg=""
while IFS= read -r bad; do
  case "$inline" in
    *" :: $bad$nl"*) ;;
    *) msg="$msg inline accepted: $bad;" ;;
  esac
  case "$block" in
    *" ::    $bad$nl"*) ;;
    *) msg="$msg block accepted: $bad;" ;;
  esac
done < "$BASE/bad"
# inline commands wrapped over lines: the outside path on the second line, then on the first;
# the last opener never closes
cat > "$BASE/wrapped.md" <<'EOF'
- c: !`pwd &&
cat /etc/second`
- d: !`cat /etc/first &&
pwd` then !`cat /etc/after`
The `!` marker: !`cat /etc/x`
- f: the `!` marker: !`cat /etc/before &&
pwd` and the `!` marker: !`cat /etc/behind`
- e: !`pwd
never closed
EOF
wrapped="$nl$(reaching_out "$BASE/wrapped.md")$nl"
for want in 'absolute path :: pwd && cat /etc/second' 'absolute path :: cat /etc/first && pwd' \
  'absolute path :: cat /etc/after' 'absolute path :: cat /etc/x' \
  'absolute path :: cat /etc/before && pwd' 'absolute path :: cat /etc/behind' \
  'unterminated :: never closed: pwd never closed'; do
  case "$wrapped" in
    *"$nl$want$nl"*) ;;
    *) msg="$msg wrapped not reported: $want;" ;;
  esac
done
if [ -z "$msg" ]; then pass "$name"; else fail "$name" "$msg"; fi

# (k) the checker accepts the in-folder checks, in both syntaxes
name="(k) checker accepts in-folder checks"
cat > "$BASE/good" <<'EOF'
pwd
grep -m1 '^Level:' CLAUDE.md 2>/dev/null || echo "none"
grep -m1 '^Templates:' CLAUDE.md 2>/dev/null || echo "none"
git rev-parse --is-inside-work-tree 2>/dev/null || echo "no git"
ls -A 2>/dev/null | head -15 | tr '\n' ' '; echo
EOF
while IFS= read -r good; do
  printf -- '- x: !`%s`\n' "$good"
done < "$BASE/good" > "$BASE/sample.md"
{ printf '```!\n'; cat "$BASE/good"; printf '```\n'; } >> "$BASE/sample.md"
# one more, wrapped over two lines
printf -- '- y: !`git rev-parse --is-inside-work-tree 2>/dev/null ||\n  echo "no git"`\n' >> "$BASE/sample.md"
msg=""
want=$(( $(grep -c . "$BASE/good") * 2 + 1 ))
count="$(load_commands "$BASE/sample.md" | grep -c .)"
[ "$count" -eq "$want" ] || msg="$msg found $count of $want samples;"
bad="$(reaching_out "$BASE/sample.md")"
[ -z "$bad" ] || msg="$msg rejected: $(printf '%s' "$bad" | tr '\n' ';')"
if [ -z "$msg" ]; then pass "$name"; else fail "$name" "$msg"; fi

if [ "$failed" -ne 0 ]; then
  echo "install tests: $failed failed"
  exit 1
fi
echo "install tests: all passed"
