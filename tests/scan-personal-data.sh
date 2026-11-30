#!/usr/bin/env bash
# Personal-data scan: tracked files, commit metadata and commit messages of the whole history.
# Generic patterns always; plus the owner's own patterns from .personal-patterns (git-ignored,
# one extended regex per line, # comments allowed). Pattern text is never printed, only file:line
# or a commit hash. grep exit status: 0 = hit, 1 = no hit, anything else = error -> exit 2.
# bash 3.2 safe.
set -u
cd "$(dirname "$0")/.." || exit 2

fail=0
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# This script holds the patterns as text, so it is the one file excluded from the file scans.
EXCLUDE=':(exclude)tests/scan-personal-data.sh'

EMAIL_RE='[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+'
PATH_RE='[A-Za-z]:[\\/]Users[\\/]|/home/[A-Za-z0-9_.-]+|/Users/[A-Za-z0-9_.-]+'
TOKEN_RE='gh[pousr]_[A-Za-z0-9]{20,}|github_pat_|sk-ant-|AKIA[0-9A-Z]{16}'

# okrc <exit status> <what>: 0 and 1 are fine, anything else is a scan error
okrc() {
  if [ "$1" -gt 1 ]; then
    echo "personal-data scan: ERROR in step '$2' (exit $1)"
    exit 2
  fi
}

report() { # report <label> <file with entries>
  if [ -s "$2" ]; then
    echo "FOUND $1:"
    sed 's/^/  /' "$2"
    fail=1
  fi
}

# Allowed addresses are removed from a line before the email test.
# Keep in step with the commit-email allowlist in step 4.
strip_allowed() {
  sed -E 's/[A-Za-z0-9._%+-]+@users\.noreply\.github\.com//g; s/noreply@anthropic\.com//g; s/noreply@github\.com//g'
}

# Commit messages: msgs = all message lines, hashes = the commit hash for each line of msgs.
: > "$tmp/msgs"; : > "$tmp/hashes"
git log --all --format=%H > "$tmp/commits"
okrc $? "git log"
while IFS= read -r h; do
  git log -1 --format=%B "$h" > "$tmp/one"
  okrc $? "git log message"
  cat "$tmp/one" >> "$tmp/msgs"
  sed "s/.*/$h/" "$tmp/one" >> "$tmp/hashes"
done < "$tmp/commits"

# report_msgs <label> <file with line numbers into msgs>
report_msgs() {
  if [ -s "$2" ]; then
    echo "FOUND $1 (commit):"
    sort -un "$2" | while IFS= read -r n; do sed -n "${n}p" "$tmp/hashes"; done | sort -u | sed 's/^/  /'
    fail=1
  fi
}

# 1. Email addresses in tracked files, except the allowed no-reply ones.
git grep -nIE "$EMAIL_RE" -- . "$EXCLUDE" > "$tmp/emails.raw"
okrc $? "git grep email"
strip_allowed < "$tmp/emails.raw" | grep -E "^[^:]*:[0-9]+:.*$EMAIL_RE" > "$tmp/emails.hit"
okrc $? "email filter"
cut -d: -f1,2 < "$tmp/emails.hit" | sort -u > "$tmp/emails"
report "email address in tracked file (path:line)" "$tmp/emails"

# 2. Home-directory paths.
git grep -nIE "$PATH_RE" -- . "$EXCLUDE" > "$tmp/paths.raw"
okrc $? "git grep paths"
cut -d: -f1,2 < "$tmp/paths.raw" | sort -u > "$tmp/paths"
report "user home path (path:line)" "$tmp/paths"

# 3. Token formats.
git grep -nIE "$TOKEN_RE" -- . "$EXCLUDE" > "$tmp/tokens.raw"
okrc $? "git grep tokens"
cut -d: -f1,2 < "$tmp/tokens.raw" | sort -u > "$tmp/tokens"
report "token-like string (path:line)" "$tmp/tokens"

# 4. Author and committer emails of the whole history.
# noreply@github.com is GitHub's own committer for web merges and the PR merge
# commit that CI checks out on pull_request events.
git log --all --format='%ae%n%ce' > "$tmp/commit-emails.raw"
okrc $? "git log emails"
sort -u < "$tmp/commit-emails.raw" | grep -vE '^$|@users\.noreply\.github\.com$|^noreply@anthropic\.com$|^noreply@github\.com$' > "$tmp/commit-emails"
okrc $? "commit email filter"
if [ -s "$tmp/commit-emails" ]; then
  echo "FOUND non-noreply commit email(s) in history: $(wc -l < "$tmp/commit-emails" | tr -d ' ') distinct"
  fail=1
fi

# 5. Commit messages: emails, home paths, tokens.
strip_allowed < "$tmp/msgs" | grep -nE "$EMAIL_RE" | cut -d: -f1 > "$tmp/m-emails"
okrc $? "message emails"
report_msgs "email address in commit message" "$tmp/m-emails"
grep -nE "$PATH_RE" "$tmp/msgs" | cut -d: -f1 > "$tmp/m-paths"
okrc $? "message paths"
report_msgs "user home path in commit message" "$tmp/m-paths"
grep -nE "$TOKEN_RE" "$tmp/msgs" | cut -d: -f1 > "$tmp/m-tokens"
okrc $? "message tokens"
report_msgs "token-like string in commit message" "$tmp/m-tokens"

# 6. The owner's own patterns (never echoed).
if [ -f .personal-patterns ]; then
  tr -d '\r' < .personal-patterns | grep -vE '^[[:space:]]*(#|$)' > "$tmp/patterns"
  okrc $? "read .personal-patterns"
  if [ -s "$tmp/patterns" ]; then
    grep -E -f "$tmp/patterns" /dev/null 2>/dev/null
    if [ $? -gt 1 ]; then
      echo "personal-data scan: invalid .personal-patterns (fix the regexes; contents not shown)"
      exit 2
    fi
    git grep -nIiE -f "$tmp/patterns" -- . "$EXCLUDE" > "$tmp/own.raw"
    okrc $? "git grep own patterns"
    cut -d: -f1,2 < "$tmp/own.raw" | sort -u > "$tmp/own-files"
    report "own pattern in tracked file (path:line)" "$tmp/own-files"
    git log --all --format='%H %an <%ae> %cn <%ce>' > "$tmp/meta"
    okrc $? "git log metadata"
    grep -iE -f "$tmp/patterns" "$tmp/meta" | cut -d' ' -f1 > "$tmp/own-commits"
    okrc $? "own patterns in metadata"
    if [ -s "$tmp/own-commits" ]; then
      echo "FOUND own pattern in commit author/committer metadata (commits):"
      sed 's/^/  /' "$tmp/own-commits"
      fail=1
    fi
    grep -niE -f "$tmp/patterns" "$tmp/msgs" | cut -d: -f1 > "$tmp/m-own"
    okrc $? "own patterns in messages"
    report_msgs "own pattern in commit message" "$tmp/m-own"
  fi
fi

if [ "$fail" -ne 0 ]; then
  echo "personal-data scan: FAILED"
  exit 1
fi
echo "personal-data scan: clean"
