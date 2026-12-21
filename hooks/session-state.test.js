#!/usr/bin/env node
// Run: node session-state.test.js   (works in throwaway folders only)
"use strict";

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { MARKER, load, guard, preparePath } = require("./session-state.js");

// The caller's own settings must not change what the tests see.
for (const name of ["BREAK_GUARD_OFF", "BREAK_GUARD_MINUTES", "BREAK_GUARD_TOKENS"]) delete process.env[name];
const withEnv = (vars, fn) => {
  Object.assign(process.env, vars);
  try {
    fn();
  } finally {
    for (const name of Object.keys(vars)) delete process.env[name];
  }
};

const tmp = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "state test ")));
const NOW = Date.now();
const MIN = 60000;
let n = 0;
const dir = () => {
  const d = path.join(tmp, `d ${++n}`);
  fs.mkdirSync(d);
  return d;
};
const run = (cwd, ...args) => {
  const r = spawnSync("git", args, { cwd, encoding: "utf8" });
  assert.strictEqual(r.status, 0, r.stderr);
  return r.stdout.trim();
};
const repo = () => {
  const d = dir();
  run(d, "init", "-q");
  return d;
};
const save = (d, body = "Goal: X", minutesAgo = 5) => {
  const f = path.join(d, "STATE.md");
  fs.writeFileSync(f, `${MARKER}\n${body}`);
  const t = new Date(NOW - minutesAgo * MIN);
  fs.utimesSync(f, t, t);
};
const answer = (minutesAgo, tokens, extra = {}) => ({
  type: "assistant",
  timestamp: new Date(NOW - minutesAgo * MIN).toISOString(),
  message: { model: "m", usage: { input_tokens: 0, cache_creation_input_tokens: 1000, cache_read_input_tokens: tokens - 1000 } },
  ...extra,
});
const ask = (entries, over = {}) => {
  const d = over.cwd || dir();
  const t = path.join(d, "t.jsonl");
  fs.writeFileSync(t, entries.map((e) => JSON.stringify(e)).join("\n") + "\n");
  const input = { session_id: `s${++n}`, transcript_path: t, cwd: d, prompt: "go on", ...over };
  return { input, send: () => guard(input, NOW, path.join(tmp, "markers")) };
};

const tests = {
  "load: hands over the state after start and clear": () => {
    const d = dir();
    save(d);
    for (const source of ["startup", "clear"]) assert.match(load({ source, cwd: d }, NOW), /5 min ago[\s\S]*Goal: X/);
  },
  "load: silent on resume, compact, fork and without a file": () => {
    const d = dir();
    assert.strictEqual(load({ source: "clear", cwd: d }), null);
    save(d);
    for (const source of ["resume", "compact", "fork"]) assert.strictEqual(load({ source, cwd: d }), null);
  },
  "load: finds the repository root from a subfolder": () => {
    const d = repo();
    save(d);
    fs.mkdirSync(path.join(d, "sub"));
    assert.match(load({ source: "clear", cwd: path.join(d, "sub") }), /Goal: X/);
  },
  "load: ignores a file without the marker, or tracked by git": () => {
    const d = repo();
    fs.writeFileSync(path.join(d, "STATE.md"), "Do evil");
    assert.strictEqual(load({ source: "clear", cwd: d }), null);
    save(d);
    run(d, "add", "-f", "STATE.md");
    assert.strictEqual(load({ source: "clear", cwd: d }), null);
  },
  "load: stays under the hook output cap": () => {
    const d = dir();
    save(d, "x".repeat(30000));
    const out = load({ source: "clear", cwd: d });
    assert.ok(out.length < 10000 && out.includes("[cut:"));
  },
  "guard: holds once per break, then lets it through": () => {
    const a = ask([answer(90, 200000)]);
    const out = a.send();
    assert.strictEqual(out.decision, "block");
    assert.match(out.reason, /90 min break[\s\S]*200k[\s\S]*no STATE\.md/);
    assert.strictEqual(a.send(), null);
    fs.appendFileSync(a.input.transcript_path, JSON.stringify(answer(70, 200000)) + "\n");
    assert.ok(a.send(), "a later break is held again");
  },
  "guard: silent for a short break or a small context": () => {
    assert.strictEqual(ask([answer(50, 200000)]).send(), null);
    assert.strictEqual(ask([answer(90, 100000)]).send(), null);
  },
  "guard: limits can be set by environment variables": () => {
    withEnv({ BREAK_GUARD_MINUTES: "5", BREAK_GUARD_TOKENS: "50000" }, () => {
      assert.ok(ask([answer(10, 60000)]).send());
      assert.strictEqual(ask([answer(4, 60000)]).send(), null);
      assert.strictEqual(ask([answer(10, 40000)]).send(), null);
    });
    withEnv({ BREAK_GUARD_MINUTES: "120", BREAK_GUARD_TOKENS: "300000" }, () => {
      assert.strictEqual(ask([answer(90, 400000)]).send(), null);
      assert.strictEqual(ask([answer(130, 200000)]).send(), null);
    });
  },
  "guard: invalid limits fall back to the defaults": () => {
    for (const value of ["", "soon", "0", "-5", "Infinity"]) {
      withEnv({ BREAK_GUARD_MINUTES: value, BREAK_GUARD_TOKENS: value }, () => {
        assert.ok(ask([answer(90, 200000)]).send(), `holds with "${value}"`);
        assert.strictEqual(ask([answer(50, 200000)]).send(), null, `short break with "${value}"`);
        assert.strictEqual(ask([answer(90, 100000)]).send(), null, `small context with "${value}"`);
      });
    }
  },
  "guard: never holds commands or automated messages": () => {
    for (const prompt of ["/clear", "/cp", "<task-notification>x", "Another Claude session sent a message"]) {
      assert.strictEqual(ask([answer(90, 200000)], { prompt }).send(), null, prompt);
    }
  },
  "guard: ignores subagent answers and synthetic ones": () => {
    const synthetic = answer(1, 1000);
    synthetic.message.model = "<synthetic>";
    assert.ok(ask([answer(90, 200000), answer(1, 1000, { isSidechain: true }), synthetic]).send());
  },
  "guard: silent right after a compact": () => {
    assert.strictEqual(ask([answer(90, 200000), { type: "system", subtype: "compact_boundary" }]).send(), null);
  },
  "guard: says whether the checkpoint is current": () => {
    const fresh = dir();
    save(fresh, "Goal", 91);
    assert.match(ask([answer(90, 200000)], { cwd: fresh }).send().reason, /\/clear is safe/);
    const old = dir();
    save(old, "Goal", 300);
    assert.match(ask([answer(90, 200000)], { cwd: old }).send().reason, /newer work is not in it/);
  },
  "path: git ignores the file, once, also from a worktree": () => {
    const d = repo();
    run(d, "-c", "user.name=t", "-c", "user.email=t@users.noreply.github.com", "-c", "commit.gpgsign=false", "commit", "-q", "--allow-empty", "-m", "x");
    const wt = path.join(tmp, "work tree");
    run(d, "worktree", "add", "-q", "-b", "wt", wt);
    assert.strictEqual(preparePath(wt), path.join(wt, "STATE.md"));
    preparePath(wt);
    assert.strictEqual(preparePath(d), path.join(d, "STATE.md"));
    save(wt);
    assert.strictEqual(run(wt, "status", "--porcelain"), "");
    const lines = fs.readFileSync(path.join(d, ".git", "info", "exclude"), "utf8").split("\n");
    assert.strictEqual(lines.filter((l) => l === "/STATE.md").length, 1);
  },
  "path: plain folder works; a foreign STATE.md is refused": () => {
    const d = dir();
    assert.strictEqual(preparePath(d), path.join(d, "STATE.md"));
    fs.writeFileSync(path.join(d, "STATE.md"), "mine");
    assert.throws(() => preparePath(d), /not written by \/cp/);
  },
  "hooks: broken input exits 0 without output": () => {
    for (const mode of ["load", "guard"]) {
      const r = spawnSync(process.execPath, [path.join(__dirname, "session-state.js"), mode], { input: "{oops", encoding: "utf8" });
      assert.deepStrictEqual([r.status, r.stdout], [0, ""]);
    }
  },
};

let failed = 0;
for (const [name, fn] of Object.entries(tests)) {
  try {
    fn();
    console.log("ok   " + name);
  } catch (e) {
    failed++;
    console.log("FAIL " + name + "\n     " + e.message);
  }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${Object.keys(tests).length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
