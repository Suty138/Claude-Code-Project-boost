#!/usr/bin/env bash
# Personal-data scan: tracked files and the commit metadata of the whole history.
# Generic patterns always; plus the owner's own patterns from .personal-patterns (git-ignored,
# one extended regex per line, # comments allowed). Pattern text is never printed, only file:line.
# bash 3.2 safe.
set -u
cd "$(dirname "$0")/.." || exit 2

fail=0
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# This script holds the patterns as text, so it is the one file excluded from the file scans.
EXCLUDE=':(exclude)tests/scan-personal-data.sh'

report() { # report <label> <file with "path:line" entries>
  if [ -s "$2" ]; then
    echo "FOUND $1:"
    sed 's/^/  /' "$2"
    fail=1
  fi
}

# 1. Email addresses in tracked files, except the allowed no-reply ones.
git grep -nIoE '[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+' -- . "$EXCLUDE" 2>/dev/null \
  | grep -vE '@users\.noreply\.github\.com$|^[^:]*:[0-9]+:noreply@anthropic\.com$' \
  | cut -d: -f1,2 | sort -u > "$tmp/emails" || true
report "email address in tracked file (path:line)" "$tmp/emails"

# 2. Home-directory paths.
git grep -nIE '[A-Za-z]:[\\/]Users[\\/]|/home/[A-Za-z0-9_.-]+|/Users/[A-Za-z0-9_.-]+' -- . "$EXCLUDE" 2>/dev/null \
  | cut -d: -f1,2 | sort -u > "$tmp/paths" || true
report "user home path (path:line)" "$tmp/paths"

# 3. Token formats.
git grep -nIE 'gh[pousr]_[A-Za-z0-9]{20,}|github_pat_|sk-ant-|AKIA[0-9A-Z]{16}' -- . "$EXCLUDE" 2>/dev/null \
  | cut -d: -f1,2 | sort -u > "$tmp/tokens" || true
report "token-like string (path:line)" "$tmp/tokens"

# 4. Author and committer emails of the whole history.
git log --all --format='%ae%n%ce' | sort -u \
  | grep -vE '^$|@users\.noreply\.github\.com$|^noreply@anthropic\.com$' > "$tmp/commit-emails" || true
if [ -s "$tmp/commit-emails" ]; then
  echo "FOUND non-noreply commit email(s) in history: $(wc -l < "$tmp/commit-emails" | tr -d ' ') distinct"
  fail=1
fi

# 5. The owner's own patterns (never echoed).
if [ -f .personal-patterns ]; then
  tr -d '\r' < .personal-patterns | grep -vE '^[[:space:]]*(#|$)' > "$tmp/patterns" || true
  if [ -s "$tmp/patterns" ]; then
    git grep -nIiE -f "$tmp/patterns" -- . "$EXCLUDE" 2>/dev/null \
      | cut -d: -f1,2 | sort -u > "$tmp/own-files" || true
    report "own pattern in tracked file (path:line)" "$tmp/own-files"
    git log --all --format='%H %an <%ae> %cn <%ce>' \
      | grep -iE -f "$tmp/patterns" | cut -d' ' -f1 > "$tmp/own-commits" || true
    if [ -s "$tmp/own-commits" ]; then
      echo "FOUND own pattern in commit author/committer metadata (commits):"
      sed 's/^/  /' "$tmp/own-commits"
      fail=1
    fi
  fi
fi

if [ "$fail" -ne 0 ]; then
  echo "personal-data scan: FAILED"
  exit 1
fi
echo "personal-data scan: clean"
