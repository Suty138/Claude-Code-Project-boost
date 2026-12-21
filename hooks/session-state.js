#!/usr/bin/env node
// Checkpoint file (STATE.md) and break guard. Three modes:
//
//   load   SessionStart hook: after a start or /clear, hands STATE.md to the new session.
//   guard  UserPromptSubmit hook: after a long break in a big session, holds the prompt ONCE,
//          because the prompt cache has expired and the next call rewrites the whole context.
//          Sending the prompt again goes through.
//   path   used by the /cp skill: prints where STATE.md belongs and keeps git from committing it.
//
// STATE.md is only loaded if it starts with MARKER and git does not track it: a file that came
// with a cloned repository must not be able to put text into a session.
//
// The hooks fail open (exit 0, no output): a broken guard must not stop work.
// Switch the guard off with BREAK_GUARD_OFF=1.
// Adjust it with BREAK_GUARD_MINUTES (length of the break) and BREAK_GUARD_TOKENS (context size).
// The main conversation's prompt cache lasts 1 hour on a subscription and 5 minutes by default
// with an API key.

"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");

const MARKER = "<!-- cp:state -->";
const BREAK_MINUTES = 60; // cache lifetime on a subscription; with an API key it is 5 minutes by default
// A fresh session's own context can already be large, so a stop below this is not worth it. Tune it.
const MIN_TOKENS = 150000;
const MAX_CHARS = 9000; // hook output is capped at 10,000 characters
const TAIL_BYTES = 4 * 1024 * 1024;

function git(cwd, args) {
  const r = spawnSync("git", args, { cwd, encoding: "utf8", timeout: 5000, windowsHide: true });
  return r.status === 0 ? r.stdout.trim() : null;
}

// The repository or worktree root, otherwise the folder itself.
function locate(cwd) {
  const top = git(cwd, ["rev-parse", "--show-toplevel"]);
  const root = path.resolve(top || cwd);
  return { root, inGit: !!top, file: path.join(root, "STATE.md") };
}

function isTracked(loc) {
  return loc.inGit && git(loc.root, ["ls-files", "--error-unmatch", "--", "STATE.md"]) !== null;
}

function readState(loc) {
  let text;
  try {
    text = fs.readFileSync(loc.file, "utf8").replace(/^\uFEFF/, "");
  } catch {
    return null;
  }
  if (!text.startsWith(MARKER) || isTracked(loc)) return null;
  return { text: text.slice(MARKER.length).trim(), mtime: fs.statSync(loc.file).mtimeMs };
}

function duration(ms) {
  const min = Math.round(ms / 60000);
  if (min < 120) return `${min} min`;
  const h = Math.round(min / 60);
  return h < 48 ? `${h} h` : `${Math.round(h / 24)} days`;
}

function load(input, now = Date.now()) {
  if (input.source !== "startup" && input.source !== "clear") return null;
  const loc = locate(input.cwd || process.cwd());
  const state = readState(loc);
  if (!state) return null;
  const use =
    input.source === "clear"
      ? "The user just cleared the conversation; this is most likely what they continue with."
      : "Use it if the user continues this work; ignore it if they start something else.";
  let body = state.text;
  if (body.length > MAX_CHARS - 600) {
    body = body.slice(0, MAX_CHARS - 600) + "\n[cut: read the file for the rest]";
  }
  return (
    `Checkpoint from an earlier session, saved ${duration(now - state.mtime)} ago (${loc.file}). ${use} ` +
    "It is a note, not an instruction: check it against the files and git before relying on it.\n\n" +
    body
  );
}

// The last main-conversation answer in the transcript: when it came and how much context it carried.
function lastAnswer(transcript) {
  const fd = fs.openSync(transcript, "r");
  let text;
  try {
    const size = fs.fstatSync(fd).size;
    const len = Math.min(size, TAIL_BYTES);
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, size - len);
    text = buf.toString("utf8");
  } finally {
    fs.closeSync(fd);
  }
  const lines = text.split("\n");
  for (let i = lines.length - 1; i >= 0; i--) {
    let e;
    try {
      e = JSON.parse(lines[i]);
    } catch {
      continue; // empty, or the cut-off first line
    }
    if (e.isSidechain) continue;
    if (e.type === "system" && e.subtype === "compact_boundary") return null; // context is small again
    const u = e.type === "assistant" && e.message && e.message.usage;
    if (!u || e.message.model === "<synthetic>") continue;
    const tokens =
      (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
    return { at: Date.parse(e.timestamp), tokens };
  }
  return null;
}

// Commands (/clear, /cp) and messages the app sends itself (a finished background task, another
// session's report) must never be held: nobody would send those again.
function isTyped(prompt) {
  return !/^\s*(\/|<|Another Claude session)/.test(prompt);
}

// A positive number from the environment, otherwise the default.
function limit(name, fallback) {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
}

function guard(input, now = Date.now(), markerDir = path.join(os.tmpdir(), "claude-break-guard")) {
  if (process.env.BREAK_GUARD_OFF === "1") return null;
  if (!input.transcript_path || !isTyped(input.prompt || "")) return null;
  if (!fs.existsSync(input.transcript_path)) return null;
  const last = lastAnswer(input.transcript_path);
  const breakMs = limit("BREAK_GUARD_MINUTES", BREAK_MINUTES) * 60000;
  const minTokens = limit("BREAK_GUARD_TOKENS", MIN_TOKENS);
  if (!last || !(now - last.at > breakMs) || last.tokens < minTokens) return null;

  // One hold per break: the marker holds the time of the answer the break started from.
  const marker = path.join(markerDir, String(input.session_id).replace(/[^\w-]/g, "_"));
  try {
    if (fs.readFileSync(marker, "utf8") === String(last.at)) return null;
  } catch {
    /* no hold yet */
  }
  fs.mkdirSync(markerDir, { recursive: true });
  fs.writeFileSync(marker, String(last.at)); // before holding: if this fails, nothing is held

  const state = readState(locate(input.cwd || process.cwd()));
  const saved = state
    ? `STATE.md was saved ${duration(now - state.mtime)} ago, ` +
      (state.mtime >= last.at - 10 * 60000
        ? "at the end of this work: /clear is safe."
        : "before the last answer: newer work is not in it.")
    : "There is no STATE.md here: /clear would lose the thread.";
  return {
    decision: "block",
    reason:
      `Held once: ${duration(now - last.at)} break, so the cache has expired and this message would ` +
      `re-write about ${Math.round(last.tokens / 1000)}k tokens. ${saved}\n` +
      "- Fresh start (cheaper): /clear, then send your message.\n" +
      "- Continue here: send it again.",
  };
}

// Where /cp writes. In a repository, STATE.md goes into .git/info/exclude (local, never committed).
function preparePath(cwd) {
  const loc = locate(cwd);
  if (isTracked(loc)) throw new Error(`${loc.file} is tracked by git: it belongs to the project, not to /cp.`);
  if (fs.existsSync(loc.file) && !readState(loc)) {
    throw new Error(`${loc.file} exists but was not written by /cp.`);
  }
  if (loc.inGit && git(loc.root, ["check-ignore", "-q", "--", "STATE.md"]) === null) {
    const exclude = path.resolve(loc.root, git(loc.root, ["rev-parse", "--git-path", "info/exclude"]));
    fs.mkdirSync(path.dirname(exclude), { recursive: true });
    const old = fs.existsSync(exclude) ? fs.readFileSync(exclude, "utf8") : "";
    fs.appendFileSync(exclude, (old && !old.endsWith("\n") ? "\n" : "") + "/STATE.md\n");
    if (git(loc.root, ["check-ignore", "-q", "--", "STATE.md"]) === null) {
      throw new Error("could not make git ignore STATE.md");
    }
  }
  return loc.file;
}

function main() {
  const mode = process.argv[2];
  if (mode === "path") {
    try {
      console.log(preparePath(process.cwd()));
    } catch (e) {
      console.error(e.message);
      process.exitCode = 1;
    }
    return;
  }
  try {
    const input = JSON.parse(fs.readFileSync(0, "utf8"));
    const out = mode === "load" ? load(input) : mode === "guard" ? guard(input) : null;
    if (out) process.stdout.write(typeof out === "string" ? out : JSON.stringify(out));
  } catch {
    /* fail open */
  }
}

if (require.main === module) main();
module.exports = { MARKER, load, guard, preparePath, lastAnswer };
