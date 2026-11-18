#!/usr/bin/env node
// Claude Code PreToolUse hook (matcher: Bash|PowerShell). Global safety guard.
// The payload's tool_name selects the quoting rules (PowerShell: backtick escapes,
// here-strings, doubled quotes); the rules below are the same for both shells.
//
// Blocks shell commands that silently destroy work or rewrite published history:
//   sed -i / --in-place                      (corrupts migrations, SQL, docs: use the Edit tool)
//   git checkout -- <file> / checkout . / -f (discards uncommitted edits)
//   git restore (working tree)               (same; `git restore --staged` alone is allowed)
//   git reset --hard
//   git stash (bare), stash pop/save/clear   (the stash stack is shared; use a WIP commit,
//                                             or `git stash push -u -m <tag>` + `apply` + `drop`)
//   git clean -f
//   git push --force / -f / --force-with-lease / +refspec
//   --no-verify (and `git commit -n`)
//
// Exit 2 + a message on stderr blocks the call and tells the model why.
// Any internal error fails open (exit 0): a broken guard must not stop all work.
// Escape hatch for the owner's own shell: BASH_GUARD_OFF=1.

"use strict";

const WRAPPERS = new Set(["sudo", "command", "env", "time", "nohup", "exec", "builtin", "nice"]);

function readStdin() {
  return new Promise((resolve) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (c) => (data += c));
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", () => resolve(data));
  });
}

// Remove heredoc bodies and quoted strings, so that text which merely MENTIONS a
// dangerous command (a commit message, an echo, a doc written via heredoc) is not
// mistaken for the command itself.
function sanitise(cmd, ps) {
  if (ps) {
    // PowerShell: backtick is the escape / line-continuation character, here-strings are
    // @'...'@ and @"..."@, and a quote is escaped by doubling it.
    let p = cmd.replace(/`\r?\n/g, " ");
    // call operator on a quoted path: `& 'C:\Program Files\Git\cmd\git.exe' ...` -> `git ...`
    p = p.replace(/&\s*(?:'([^']*)'|"([^"]*)")/g, (m, a, b) => " " + baseName(a || b).replace(/\s+/g, "_") + " ");
    p = p.replace(/@'[\s\S]*?\n'@/g, "''").replace(/@"[\s\S]*?\n"@/g, '""');
    p = p.replace(/"(?:[^"`]|`[\s\S]|"")*"/g, '""');
    p = p.replace(/'(?:[^']|'')*'/g, "''");
    return p;
  }
  let s = cmd.replace(/<<-?\s*(['"]?)([A-Za-z_][A-Za-z0-9_]*)\1[^\n]*\n[\s\S]*?\n\s*\2(?=\s|$)/g, "\n");
  s = s.replace(/"(?:[^"\\]|\\[\s\S])*"/g, '""');
  s = s.replace(/'[^']*'/g, "''");
  return s;
}

function splitSegments(s, ps) {
  return s
    .replace(ps ? /\$\(|@\(|\(|\)|\{|\}/g : /\$\(|`|\(|\)|\{|\}/g, ";")
    .split(/&&|\|\||[;|&\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
}

function baseName(tok) {
  return tok.replace(/^.*[\\/]/, "").replace(/\.exe$/i, "");
}

function shortFlags(tokens, letter) {
  // true if any short-flag cluster (-abc, not --long) contains the letter
  return tokens.some((t) => /^-[A-Za-z]+$/.test(t) && t.includes(letter));
}

function stripWrappers(tokens) {
  let t = tokens.slice();
  for (let guard = 0; guard < 10 && t.length; guard++) {
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(t[0]) || WRAPPERS.has(baseName(t[0]))) {
      t.shift();
      continue;
    }
    if (baseName(t[0]) === "xargs") {
      t.shift();
      while (t.length && t[0].startsWith("-")) t.shift();
      continue;
    }
    const ex = t.findIndex((x) => x === "-exec" || x === "-execdir");
    if (ex > 0 && baseName(t[0]) === "find") {
      t = t.slice(ex + 1);
      continue;
    }
    break;
  }
  return t;
}

function checkSed(tokens) {
  const rest = tokens.slice(1);
  const inPlace = rest.some((t) => /^--in-place(=.*)?$/.test(t)) || shortFlags(rest, "i") ||
    rest.some((t) => /^-i./.test(t) && !t.startsWith("--"));
  if (inPlace) {
    return "sed -i edits files in place and has corrupted migrations, SQL and docs. Use the Edit/Write tool instead (or write to a new file with sed ... > out and review it).";
  }
  return null;
}

function checkGit(tokens) {
  let i = 1;
  // skip git's global options: -C <dir>, -c <k=v>, --git-dir=..., --no-pager, etc.
  while (i < tokens.length && tokens[i].startsWith("-")) {
    if (tokens[i] === "-C" || tokens[i] === "-c" || tokens[i] === "--git-dir" || tokens[i] === "--work-tree") i += 2;
    else i += 1;
  }
  const sub = tokens[i];
  const args = tokens.slice(i + 1);
  if (!sub) return null;

  if (args.includes("--no-verify")) {
    return "--no-verify skips the project's hooks. Fix the failing hook instead; do not bypass it.";
  }

  switch (sub) {
    case "commit":
      if (shortFlags(args, "n")) return "git commit -n is --no-verify. Fix the failing hook instead of bypassing it.";
      return null;

    case "checkout":
      if (args.includes("--") || args.includes(".") || args.includes("-f") || args.includes("--force") ||
          args.includes("--ours") || args.includes("--theirs")) {
        return "git checkout -- <path> / checkout . / -f overwrites uncommitted work irrecoverably. Commit a WIP first, use `git switch <branch>` to change branch, or `git diff > file.patch` to keep a copy.";
      }
      return null;

    case "restore": {
      const staged = args.includes("--staged") || args.includes("-S");
      const worktree = args.includes("--worktree") || args.includes("-W");
      if (!staged || worktree) {
        return "git restore overwrites uncommitted working-tree changes irrecoverably. Commit a WIP or save a patch first. (`git restore --staged <path>` alone is allowed.)";
      }
      return null;
    }

    case "reset":
      if (args.includes("--hard")) {
        return "git reset --hard discards all uncommitted work. Commit a WIP first; to move a branch use a new branch or `git revert`.";
      }
      return null;

    case "stash": {
      const action = args[0];
      if (!action || action.startsWith("-")) {
        return "A bare `git stash` uses the stack shared by every worktree and session. Use a WIP commit, or `git stash push -u -m <unique-tag>`, restore with `git stash apply <sha>`, then drop it.";
      }
      if (action === "pop") {
        return "`git stash pop` may pop another session's entry from the shared stack. Use `git stash apply <sha>` of YOUR entry, then `git stash drop` it by its tagged ref.";
      }
      if (action === "save" || action === "clear") {
        return `git stash ${action} is not allowed (shared stack). Use a WIP commit or \`git stash push -u -m <unique-tag>\`.`;
      }
      if (action === "push") {
        const rest = args.slice(1);
        const tagged = rest.includes("-m") || rest.includes("--message") || rest.some((t) => /^--message=/.test(t)) ||
          shortFlags(rest, "m");
        if (!tagged) return "`git stash push` needs a unique tag: `git stash push -u -m <unique-tag>`.";
      }
      return null;
    }

    case "clean":
      if (args.includes("--force") || shortFlags(args, "f")) {
        return "git clean -f deletes untracked files irrecoverably. Run `git clean -n` (dry run) and delete specific paths by hand if really needed.";
      }
      return null;

    case "push":
      if (args.includes("--force") || args.includes("-f") || shortFlags(args, "f") ||
          args.some((t) => /^--force-with-lease/.test(t) || t === "--force-if-includes") ||
          args.some((t) => /^\+[^\s]/.test(t))) {
        return "Force-pushing rewrites published history. Push normally, or ask the owner to run the force-push themselves.";
      }
      return null;

    default:
      return null;
  }
}

function check(command, ps) {
  const segments = splitSegments(sanitise(command, ps), ps);
  for (const seg of segments) {
    const tokens = stripWrappers(seg.split(/\s+/).filter(Boolean));
    if (!tokens.length) continue;
    const prog = baseName(tokens[0]);
    let reason = null;
    if (prog === "sed") reason = checkSed(tokens);
    else if (prog === "git") reason = checkGit(tokens);
    if (reason) return { seg, reason };
  }
  return null;
}

async function main() {
  if (process.env.BASH_GUARD_OFF === "1") return 0;
  let payload;
  try {
    payload = JSON.parse(await readStdin());
  } catch (e) {
    return 0;
  }
  const command = payload && payload.tool_input && payload.tool_input.command;
  if (typeof command !== "string" || !command) return 0;
  let hit;
  try {
    hit = check(command, payload.tool_name === "PowerShell");
  } catch (e) {
    return 0;
  }
  if (!hit) return 0;
  process.stderr.write(`BLOCKED by ~/.claude/hooks/bash-guard.js: \`${hit.seg.slice(0, 120)}\`\n${hit.reason}\nIf this is truly needed, ask the user to run it themselves.\n`);
  return 2;
}

if (require.main === module) {
  main().then((code) => process.exit(code));
} else {
  module.exports = { check };
}
