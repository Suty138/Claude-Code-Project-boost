#!/usr/bin/env node
// Run: node session-state.test.js   (works in throwaway folders only)
"use strict";

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { MARKER, load, guard, idleArm, idleCheck, idleEnd, preparePath } = require("./session-state.js");

// The caller's own settings must not change what the tests see.
for (const name of ["BREAK_GUARD_OFF", "BREAK_GUARD_MINUTES", "BREAK_GUARD_TOKENS", "IDLE_CP_OFF", "IDLE_CP_MINUTES", "IDLE_CP_TOKENS", "CLAUDE_CODE_ENTRYPOINT","GIT_LITERAL_PATHSPECS"]) {
  delete process.env[name];
}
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
const save = (d, body = "Goal: X", minutesAgo = 5, name = "HANDOFF.md") => {
  const f = path.join(d, name);
  fs.writeFileSync(f, `${MARKER}\n${body}`);
  const t = new Date(NOW - minutesAgo * MIN);
  fs.utimesSync(f, t, t);
};
const commit = (d) =>
  run(d, "-c", "user.name=t", "-c", "user.email=t@users.noreply.github.com", "-c", "commit.gpgsign=false", "commit", "-q", "--allow-empty", "-m", "x");
// A new worktree of main, on its own branch.
const made = [];
const tree = (main, branch, wt = path.join(tmp, `w ${++n}`)) => {
  run(main, "worktree", "add", "-q", "-b", branch, wt);
  made.push(wt);
  return wt;
};
// One repository for all worktree tests, because git is slow to set up: the main checkout on trunk
// and the worktrees a to d. Each call removes every checkpoint, so no test sees another's.
let shared;
const fixture = () => {
  if (!shared) {
    const main = repo();
    run(main, "symbolic-ref", "HEAD", "refs/heads/trunk");
    commit(main);
    made.push(main);
    const [a, b, c, d] = ["a", "b", "c", "d"].map((name) => tree(main, `feature/${name}`));
    shared = { main, a, b, c, d };
  }
  for (const folder of made) {
    for (const name of ["HANDOFF.md", "STATE.md"]) fs.rmSync(path.join(folder, name), { force: true });
  }
  return shared;
};
// A worktree whose HANDOFF.md git tracks (staged is enough).
const trackedTree = (main, branch, minutesAgo) => {
  const wt = tree(main, branch);
  save(wt, "# Tracked", minutesAgo);
  run(wt, "add", "-f", "HANDOFF.md");
  return wt;
};
const read = (d, name) => fs.readFileSync(path.join(d, name), "utf8");
const exists = (d, name) => fs.existsSync(path.join(d, name));
const hint = (cwd, source = "startup") => load({ source, cwd }, NOW);
// load with a stand-in for spawnSync; the module is loaded again to pick it up.
const hintWith = (spawn, cwd) => {
  const cp = require("child_process");
  const real = cp.spawnSync;
  const id = require.resolve("./session-state.js");
  cp.spawnSync = (cmd, args, options) => spawn(args, options, () => real(cmd, args, options));
  try {
    delete require.cache[id];
    return require(id).load({ source: "startup", cwd }, NOW);
  } finally {
    cp.spawnSync = real;
    delete require.cache[id];
  }
};
// A git that answers without running: it lists the folders as worktrees and calls every checkpoint
// in them tracked. Returns the hint and the calls made.
const counted = (folders) => {
  const here = dir();
  const calls = [];
  const out = hintWith((args, { cwd }) => {
    calls.push(`${args[0]} ${path.basename(cwd)}`);
    const answers = {
      "rev-parse": cwd,
      worktree: [here, ...folders].map((f) => `worktree ${f}\nbranch refs/heads/x\n`).join("\n"),
      "ls-files": "HANDOFF.md",
    };
    return { status: 0, stdout: answers[args[0]] };
  }, here);
  return { out, calls, local: [`rev-parse ${path.basename(here)}`, `worktree ${path.basename(here)}`] };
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
const user = (content, extra = {}) => ({ type: "user", message: { role: "user", content }, ...extra });
const toolUse = (name, extra = {}) => ({
  type: "assistant",
  timestamp: new Date(NOW - 90 * MIN).toISOString(),
  message: { model: "m", content: [{ type: "tool_use", name, input: {} }] },
  ...extra,
});
// The script as the hook or /handoff runs it; its hold markers land in the throwaway folder.
const spawn = (mode, input, cwd = tmp) =>
  spawnSync(process.execPath, [path.join(__dirname, "session-state.js"), mode], {
    cwd,
    input,
    encoding: "utf8",
    timeout: 30000, // an idle timer that should have quit must fail the test, not stall it
    env: { ...process.env, TMPDIR: tmp, TEMP: tmp, TMP: tmp },
  });
const script = (...args) => {
  const r = spawn(...args);
  return [r.status, r.stdout];
};

// A session whose turn ended at NOW. check(m) looks at the timer m minutes later.
const stop = (entries = [answer(0.1, 200000)], over = {}) => {
  const { input } = ask(entries, over);
  const tokens = path.join(tmp, "timers");
  const timer = idleArm(input, NOW, tokens);
  return {
    input,
    timer,
    again: () => idleArm(input, NOW, tokens),
    check: (minutes = 50) => idleCheck(timer, input, NOW + minutes * MIN),
    add: (...more) => fs.appendFileSync(input.transcript_path, more.map((e) => JSON.stringify(e) + "\n").join("")),
  };
};
const fires = (s, minutes) => assert.match(String(s.check(minutes)), /^Automatic idle checkpoint/);
const silent = (s, minutes) => assert.strictEqual(s.check(minutes), null);
const later = (minutes, extra = {}) => ({ timestamp: new Date(NOW + minutes * MIN).toISOString(), ...extra });
const wake = () => {
  const text = stop().check();
  return user(`<task-notification>\n<summary>Stop hook feedback</summary>\n</task-notification>\n<system-reminder>\nStop hook blocking error from command "Stop": ${text}\n</system-reminder>`);
};
// What the checkpoint turn itself leaves behind: the skill call, its result and the skill's text.
const skillTurn = () => [
  toolUse("Skill"),
  user([{ type: "tool_result", content: "Launching skill: handoff" }]),
  user([{ type: "text", text: "Base directory for this skill: handoff" }], { isMeta: true }),
  answer(0.1, 200000),
];

const tests = {
  "idle: waits, then fires once the minutes have passed": () => {
    const s = stop();
    assert.strictEqual(s.check(0), "wait");
    assert.strictEqual(s.check(49.9), "wait");
    fires(s, 50);
    const text = s.check(50);
    assert.match(text, /50 minutes without input, nobody is at the keyboard/);
    assert.match(text, /\/handoff skill now and do nothing else: do not continue the task, start nothing, ask nothing/);
    assert.match(text, /Leave running background processes alone and name them in the checkpoint\./);
    assert.match(text, /repeat it in one line at the end\. Then end the turn\.$/);
  },
  "idle: the text holds nothing from the input or a file": () => {
    const d = dir();
    save(d, "# SECRET-HEADING", 500);
    const s = stop([user("SECRET-PROMPT"), answer(0.1, 200000)], { cwd: d, prompt: "SECRET-INPUT" });
    fires(s);
    assert.doesNotMatch(s.check(), /SECRET|STATE|HANDOFF|d \d/);
  },
  "idle: does not arm when switched off or headless": () => {
    withEnv({ IDLE_CP_OFF: "1" }, () => assert.strictEqual(stop().timer, null));
    withEnv({ CLAUDE_CODE_ENTRYPOINT: "sdk-cli" }, () => assert.strictEqual(stop().timer, null));
    withEnv({ CLAUDE_CODE_ENTRYPOINT: "cli" }, () => assert.ok(stop().timer));
  },
  "idle: does not arm without a transcript or a session": () => {
    for (const over of [{ transcript_path: undefined }, { transcript_path: path.join(tmp, "none.jsonl") }, { session_id: undefined }]) {
      assert.strictEqual(stop(undefined, over).timer, null, JSON.stringify(over));
    }
  },
  "idle: only shell tasks leave it armed; absent or empty is fine": () => {
    const armed = (...types) => stop(undefined, { background_tasks: types.map((type) => ({ id: "a", type })) }).timer;
    assert.ok(armed("shell"), "a dev server");
    assert.ok(armed("shell", "shell"));
    for (const types of [["subagent"], ["workflow"], ["monitor"], ["shell", "subagent"], ["subagent", "shell"], [undefined], ["new kind"]]) {
      assert.strictEqual(armed(...types), null, JSON.stringify(types));
    }
    assert.ok(stop(undefined, { background_tasks: [] }).timer);
    assert.ok(stop(undefined, { background_tasks: undefined }).timer);
  },
  "idle: the checkpoint's own turn does not arm again": () => {
    const before = [user("go on"), answer(1, 200000)];
    assert.strictEqual(stop([...before, wake(), answer(0.1, 200000)]).timer, null, "without the skill");
    assert.strictEqual(stop([...before, wake(), ...skillTurn()]).timer, null, "after the skill's own entries");
    const blocks = user([{ type: "text", text: wake().message.content }]);
    assert.strictEqual(stop([blocks, answer(0.1, 200000)]).timer, null, "as text blocks");
  },
  "idle: a normal turn after the checkpoint arms again": () => {
    const entries = [wake(), ...skillTurn(), user("thanks, go on"), answer(0.1, 200000)];
    fires(stop(entries));
    assert.ok(stop([wake(), user("subagent", { isSidechain: true }), user("next"), answer(0.1, 200000)]).timer);
    assert.ok(stop([user("go"), answer(0.1, 200000), { ...wake(), isSidechain: true }]).timer, "a subagent's wake");
  },
  "idle: the own turn is checked again when firing": () => {
    const s = stop();
    const w = wake();
    s.add({ ...w, timestamp: new Date(NOW - MIN).toISOString() }); // written late, stamped before the stop
    silent(s);
  },
  "idle: a newer stop replaces the timer, also one that does not arm": () => {
    const s = stop();
    s.again();
    silent(s, 1);
    silent(s, 50);
    const busy = stop();
    idleArm({ ...busy.input, background_tasks: [{}] }, NOW, path.join(tmp, "timers"));
    silent(busy, 1);
    const other = stop();
    stop(); // another session
    fires(other);
  },
  "idle: a running turn blocks firing": () => {
    for (const entry of [user("more", later(10)), answer(-10, 200000)]) {
      const s = stop();
      s.add(entry);
      silent(s);
    }
  },
  "idle: sidechain and other entry types are not activity": () => {
    const s = stop();
    s.add(user("sub", later(10, { isSidechain: true })), answer(-10, 1, { isSidechain: true }), { type: "system", ...later(10) });
    fires(s);
  },
  "idle: silent when the computer slept past the cutoff": () => {
    const s = stop();
    fires(s, 57);
    silent(s, 58);
    silent(s, 600);
  },
  "idle: silent for a small or unknown context": () => {
    silent(stop([answer(0.1, 149000)]));
    fires(stop([answer(0.1, 150000)]));
    silent(stop([user("go")]));
    silent(stop([answer(0.1, 200000), { type: "system", subtype: "compact_boundary" }]));
    silent(stop([answer(0.1, 200000, { timestamp: undefined })]));
  },
  "idle: HANDOFF.md is fresh only if saved just before the last answer": () => {
    const at = (secondsBefore) => {
      const d = dir();
      save(d, "Goal", 10 + secondsBefore / 60);
      return stop([answer(10, 200000)], { cwd: d });
    };
    silent(at(1));
    silent(at(119));
    fires(at(121)); // older: newer work is not in it
    fires(at(-1)); // saved after the last answer: probably another session's
    fires(at(-300));
  },
  "idle: the end of the session stops its timer, and only that one": () => {
    const tokens = path.join(tmp, "timers");
    const s = stop();
    const other = stop();
    idleEnd(s.input, tokens);
    silent(s, 1);
    silent(s, 50);
    fires(other);
  },
  "idle: ending a session creates nothing": () => {
    const tokens = path.join(tmp, "no timers");
    idleEnd({ session_id: "never stopped" }, tokens);
    assert.ok(!fs.existsSync(tokens));
    fs.mkdirSync(tokens);
    idleEnd({ session_id: "never stopped" }, tokens);
    idleEnd({}, tokens);
    assert.deepStrictEqual(fs.readdirSync(tokens), []);
  },
  "idle: a session that ends during the last check is not woken": () => {
    const s = stop();
    const input = {
      ...s.input,
      // read while HANDOFF.md is looked up, after the first look at the token
      get cwd() {
        idleEnd(s.input, path.join(tmp, "timers"));
        return s.input.cwd;
      },
    };
    assert.strictEqual(idleCheck(s.timer, input, NOW + 50 * MIN), null);
  },
  "idle: does not arm while loops or schedules exist, but ends the older timer": () => {
    assert.strictEqual(stop(undefined, { session_crons: [{ id: "a" }] }).timer, null);
    assert.ok(stop(undefined, { session_crons: [] }).timer);
    assert.ok(stop(undefined, { session_crons: undefined }).timer);
    const s = stop();
    idleArm({ ...s.input, session_crons: [{}] }, NOW, path.join(tmp, "timers"));
    silent(s, 1);
  },
  "idle: a session id cannot name a file outside the token folder": () => {
    const tokens = path.join(tmp, "timers");
    const s = stop(undefined, { session_id: "../x" });
    assert.strictEqual(path.dirname(s.timer.file), tokens);
    const outside = path.join(tmp, "keep");
    fs.writeFileSync(outside, "mine");
    idleEnd({ session_id: "../keep" }, tokens);
    assert.ok(fs.existsSync(outside));
  },
  "idle: the idle-end script stops the running session's timer, silently": () => {
    const { input } = ask([answer(0.1, 200000)]);
    const tokens = path.join(tmp, "claude-idle-checkpoint"); // where the script looks, given TMP
    const timer = idleArm(input, NOW, tokens);
    assert.deepStrictEqual(script("idle-end", JSON.stringify({ session_id: input.session_id, reason: "clear" })), [0, ""]);
    assert.strictEqual(idleCheck(timer, input, NOW), null);
    assert.deepStrictEqual(script("idle-end", "{oops"), [0, ""]);
  },
  "idle: limits come from the environment, invalid ones fall back": () => {
    withEnv({ IDLE_CP_MINUTES: "5", IDLE_CP_TOKENS: "50000" }, () => {
      const s = stop([answer(0.1, 60000)]);
      assert.strictEqual(s.check(4), "wait");
      fires(s, 5);
      assert.match(s.check(5), /5 minutes/);
      silent(s, 6);
      silent(stop([answer(0.1, 40000)]), 5);
    });
    for (const value of ["", "soon", "0", "-5", "Infinity"]) {
      withEnv({ IDLE_CP_MINUTES: value, IDLE_CP_TOKENS: value }, () => {
        const s = stop();
        assert.strictEqual(s.check(49), "wait", `"${value}"`);
        fires(s, 50);
        silent(stop([answer(0.1, 100000)]));
      });
    }
  },
  "idle: polls every 30 s, faster only for tiny waits": () => {
    assert.strictEqual(stop().timer.pollMs, 30000);
    withEnv({ IDLE_CP_MINUTES: "0.05" }, () => assert.strictEqual(stop().timer.pollMs, 300));
  },
  "idle: script wakes with exit 2, stderr only": () => {
    // 12 s: the timer stays silent when more than 15% late, and a busy machine can stall for a second.
    withEnv({ IDLE_CP_MINUTES: "0.2" }, () => {
      const { input } = ask([answer(0.1, 200000)]);
      const started = Date.now();
      const r = spawn("idle", JSON.stringify(input));
      assert.deepStrictEqual([r.status, r.stdout], [2, ""]);
      assert.match(r.stderr,/^Automatic idle checkpoint[\s\S]*end the turn\.$/);
      assert.ok(Date.now() - started >= 12000, "it waited");
    });
  },
  "idle: script is silent on malformed input and when it cannot check": () => {
    const quiet = (input) => {
      const r = spawn("idle", input);
      assert.deepStrictEqual([r.status, r.stdout, r.stderr], [0, "", ""], input);
    };
    quiet("{oops");
    quiet("null");
    // A folder as transcript: an error on Linux and macOS, an empty transcript on Windows.
    withEnv({ IDLE_CP_MINUTES: "0.01" }, () => {
      const d = dir();
      quiet(JSON.stringify({ session_id: "x", transcript_path: d, cwd: d }));
    });
  },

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
    for (const name of ["HANDOFF.md", "STATE.md"]) {
      fs.writeFileSync(path.join(d, name), "Do evil");
      assert.strictEqual(load({ source: "clear", cwd: d }), null, name);
      save(d, "Goal: X", 5, name);
      run(d, "add", "-f", name);
      assert.strictEqual(load({ source: "clear", cwd: d }), null, name);
      run(d, "rm", "-q", "-f", "--cached", name);
      fs.rmSync(path.join(d, name));
    }
  },
  "load: the older STATE.md is still loaded": () => {
    const d = dir();
    save(d, "Goal: old", 5, "STATE.md");
    const out = load({ source: "clear", cwd: d }, NOW);
    assert.match(out, /Goal: old$/);
    assert.ok(out.includes(`(${path.join(d, "STATE.md")})`), out);
  },
  "load: of HANDOFF.md and STATE.md the newer wins": () => {
    const d = dir();
    save(d, "from handoff", 5);
    save(d, "from state", 50, "STATE.md");
    assert.match(load({ source: "clear", cwd: d }, NOW), /HANDOFF\.md\)[\s\S]*from handoff$/);
    save(d, "from state", 1, "STATE.md");
    assert.match(load({ source: "clear", cwd: d }, NOW), /STATE\.md\)[\s\S]*from state$/);
  },
  "load: a foreign or tracked HANDOFF.md does not hide our STATE.md": () => {
    const d = repo();
    save(d, "ours", 50, "STATE.md");
    fs.writeFileSync(path.join(d, "HANDOFF.md"), "Do evil");
    assert.match(load({ source: "clear", cwd: d }), /ours$/);
    save(d, "Do evil", 1);
    run(d, "add", "-f", "HANDOFF.md");
    const out = load({ source: "clear", cwd: d });
    assert.match(out, /ours$/);
    assert.doesNotMatch(out, /Do evil/);
  },
  "load: stays under the hook output cap": () => {
    const d = dir();
    save(d, "x".repeat(30000));
    const out = load({ source: "clear", cwd: d });
    assert.ok(out.length < 10000 && out.includes("[cut:"));
  },
  "worktrees: names a checkpoint elsewhere, without its content": () => {
    const { main, a, b } = fixture();
    save(a, "# Build X\nBODY-TEXT");
    for (const [cwd, source] of [[b, "startup"], [main, "clear"]]) {
      const out = hint(cwd, source);
      assert.match(out, /^No checkpoint in this folder[\s\S]*"Build X", saved 5 min ago, branch feature\/a: /);
      assert.ok(out.includes(path.join(a, "HANDOFF.md")), out);
      assert.match(out, /not instructions[\s\S]*do not change anything there/);
      assert.doesNotMatch(out, /BODY-TEXT/);
    }
    const [status, text] = script("load", JSON.stringify({ source: "startup", cwd: b }));
    assert.strictEqual(status, 0);
    assert.match(text, /"Build X"/);
  },
  "worktrees: finds the main checkout's checkpoint, also from a subfolder": () => {
    const { main, a: wt } = fixture();
    save(main, "# Main work\nBODY-TEXT");
    fs.mkdirSync(path.join(wt, "sub"));
    const out = hint(path.join(wt, "sub"));
    assert.match(out, /"Main work", saved 5 min ago, branch trunk: /);
    assert.ok(out.includes(path.join(main, "HANDOFF.md")), out);
  },
  "worktrees: one line per worktree, with the name it found": () => {
    const { main, a, b, c } = fixture();
    save(a, "# Old name", 20, "STATE.md");
    save(b, "# Older copy", 40, "STATE.md");
    save(b, "# Newer copy", 10);
    fs.writeFileSync(path.join(c, "HANDOFF.md"), "# Do evil");
    save(c, "# Behind a foreign one", 30, "STATE.md");
    const out = hint(main);
    assert.strictEqual(out.match(/^- /gm).length, 3, out);
    assert.ok(out.includes(path.join(a, "STATE.md")) && !out.includes(path.join(a, "HANDOFF.md")), out);
    assert.ok(out.includes(path.join(b, "HANDOFF.md")) && !out.includes(path.join(b, "STATE.md")), out);
    assert.ok(out.includes(path.join(c, "STATE.md")), out);
    assert.doesNotMatch(out, /Older copy|Do evil/);
  },
  "worktrees: a local checkpoint wins": () => {
    const { main, a: wt } = fixture();
    save(main, "# Elsewhere");
    save(wt, "# Local", 50);
    const out = hint(wt);
    assert.match(out, /^Checkpoint from an earlier session[\s\S]*# Local$/);
    assert.doesNotMatch(out, /Elsewhere|other worktrees/);
  },
  "worktrees: ignores a file without the marker, tracked, or one git cannot check": () => {
    const { main, a: here, b: plain } = fixture();
    fs.writeFileSync(path.join(plain, "HANDOFF.md"), "# Do evil");
    trackedTree(main, "tracked");
    const corrupt = tree(main, "corrupt");
    save(corrupt, "# Corrupt");
    fs.writeFileSync(path.resolve(corrupt, run(corrupt, "rev-parse", "--git-path", "index")), "garbage");
    assert.strictEqual(hint(here), null);
    save(main, "# Good");
    const out = hint(here);
    assert.match(out, /"Good"/);
    assert.doesNotMatch(out, /Do evil|Tracked|Corrupt/);
  },
  "worktrees: ignores a listed folder that lost its .git": () => {
    const { main, a: here } = fixture();
    // outside any repository, and inside the main checkout
    for (const wt of [tree(main, "outside"), tree(main, "nested", path.join(main, "nested"))]) {
      save(wt, "# Orphan");
      fs.rmSync(path.join(wt, ".git"));
    }
    assert.strictEqual(hint(here), null);
    save(main, "# Good");
    assert.strictEqual(hint(here).match(/^- /gm).length, 1);
  },
  "worktrees: deleted folders do no harm; spaces and umlauts work": () => {
    const { main, a: here } = fixture();
    const gone = tree(main, "gone");
    save(gone, "# Gone");
    fs.rmSync(gone, { recursive: true, force: true });
    assert.strictEqual(hint(here), null);
    const wt = tree(main, "umlaut", path.join(tmp, "w \u00fcber \u00e4ll"));
    save(wt, "# Umlaut");
    const out = hint(here);
    assert.ok(out.includes(path.join(wt, "HANDOFF.md")), out);
    assert.doesNotMatch(out, /Gone/);
  },
  "worktrees: at most 3, newest first; invalid ones do not count": () => {
    const { main, a, b, c, d } = fixture();
    for (const [wt, age] of [[c, 30], [a, 10], [d, 40], [b, 20]]) save(wt, "# Work", age);
    trackedTree(main, "newest", 1);
    fs.writeFileSync(path.join(main, "HANDOFF.md"), "no marker");
    assert.deepStrictEqual(hint(main).match(/branch [\w/]+/g), ["branch feature/a", "branch feature/b", "branch feature/c"]);
  },
  "worktrees: no git call for a folder without a marked file, at most 10 for the rest": () => {
    const folder = (body) => {
      const f = dir();
      if (body) fs.writeFileSync(path.join(f, "HANDOFF.md"), body);
      return f;
    };
    const cheap = counted([folder(), folder("# no marker"), folder()]);
    assert.strictEqual(cheap.out, null);
    assert.deepStrictEqual(cheap.calls, cheap.local);
    // 12 marked but tracked files, the first one the oldest
    const tracked = Array.from({ length: 12 }, (_, i) => {
      const f = dir();
      save(f, "# T", 100 - i);
      return f;
    });
    const many = counted(tracked);
    assert.strictEqual(many.out, null);
    const newest = tracked.slice(2).reverse().map((f) => path.basename(f));
    assert.deepStrictEqual(many.calls, [...many.local, ...newest.flatMap((f) => [`rev-parse ${f}`, `ls-files ${f}`])]);
  },
  "worktrees: a title loses control characters and comes from the first line only": () => {
    const { main, a, b } = fixture();
    save(a, "# Ti\u001b[31mt\u0007le\u202e", 10);
    save(b, "Notes\n```sh\n# rm SECRET-LINE\n```", 20);
    const out = hint(main);
    assert.match(out, /"Ti\[31mtle", saved 10 min ago[\s\S]*"untitled", saved 20 min ago/);
    assert.doesNotMatch(out, /SECRET-LINE|[\u001b\u0007\u202e]/);
  },
  "worktrees: long title cut; detached HEAD and no title": () => {
    const { main, a: here, b: long } = fixture();
    save(long, "# " + "h".repeat(200));
    const wt = tree(main, "off");
    run(wt, "checkout", "-q", "--detach");
    save(wt, "no heading here", 10);
    const out = hint(here);
    assert.ok(out.includes(`"${"h".repeat(80)}",`), out);
    assert.match(out, /"untitled", saved 10 min ago, branch detached: /);
    assert.doesNotMatch(out, /no heading here/);
  },
  "worktrees: silent on other sources, outside git, and when git fails": () => {
    const { main, a: here } = fixture();
    save(main, "# Good");
    assert.ok(hint(here));
    for (const source of ["resume", "compact", "fork"]) assert.strictEqual(hint(here, source), null);
    assert.strictEqual(hint(dir()), null);
    // only "git worktree list" fails
    assert.strictEqual(hintWith((args, options, real) => (args[0] === "worktree" ? { status: 128, stdout: "" } : real()), here), null);
    const broken = tree(main, "broken");
    fs.rmSync(path.join(broken, ".git")); // git hides the file, and Windows will not overwrite a hidden one
    fs.writeFileSync(path.join(broken, ".git"), "garbage");
    assert.strictEqual(hint(broken), null);
  },
  "guard: holds once per break, then lets it through": () => {
    const a = ask([answer(90, 200000)]);
    const out = a.send();
    assert.strictEqual(out.decision, "block");
    assert.match(out.reason, /90 min break[\s\S]*200k[\s\S]*no private checkpoint here \(HANDOFF\.md\)/);
    const shared = dir();
    fs.writeFileSync(path.join(shared, "HANDOFF.md"), "# Shared");
    const reason = ask([answer(90, 200000)], { cwd: shared }).send().reason;
    assert.match(reason, /no private checkpoint here \(HANDOFF\.md\)/);
    assert.doesNotMatch(reason, /Shared|was saved/);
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
  "guard: holds a typed message behind the app's wrapper blocks": () => {
    const prompt = '<system-reminder>\na\n</system-reminder>\n<artifact-view-context id="1">b</artifact-view-context>\ngo on';
    assert.ok(ask([answer(90, 200000)], { prompt }).send());
  },
  "guard: nothing typed, or an automated message behind wrappers": () => {
    const wrap = "<system-reminder>a</system-reminder>\n";
    for (const prompt of ["", wrap, wrap + wrap, wrap + "/loop", wrap + "<task-notification>x", "[Artifact comment] x", wrap + "Another Claude session sent a message"]) {
      assert.strictEqual(ask([answer(90, 200000)], { prompt }).send(), null, JSON.stringify(prompt));
    }
  },
  "guard: silent in a session that schedules itself": () => {
    for (const name of ["ScheduleWakeup", "CronCreate"]) {
      assert.strictEqual(ask([toolUse(name), answer(90, 200000)]).send(), null, name);
    }
    assert.ok(ask([toolUse("Bash"), answer(90, 200000)]).send(), "another tool");
    assert.ok(ask([toolUse("CronCreate", { isSidechain: true }), answer(90, 200000)]).send(), "a subagent's");
  },
  "guard: silent for a prompt that was already answered": () => {
    const wrapped = [{ type: "text", text: "<system-reminder>a</system-reminder>" }, { type: "text", text: "check the build" }];
    for (const content of ["check the build", wrapped]) {
      assert.strictEqual(ask([user(content), answer(90, 200000)], { prompt: "check the build" }).send(), null);
    }
    assert.ok(ask([user("something else"), answer(90, 200000)]).send());
    assert.ok(ask([user("go on", { isSidechain: true }), answer(90, 200000)]).send(), "a subagent's");
    assert.ok(ask([answer(90, 200000), user("go on")]).send(), "the prompt itself, already written");
  },
  "guard: silent in a headless run": () => {
    withEnv({ CLAUDE_CODE_ENTRYPOINT: "sdk-cli" }, () => assert.strictEqual(ask([answer(90, 200000)]).send(), null));
    withEnv({ CLAUDE_CODE_ENTRYPOINT: "cli" }, () => assert.ok(ask([answer(90, 200000)]).send()));
  },
  "guard: ignores subagent answers and synthetic ones": () => {
    const synthetic = answer(1, 1000);
    synthetic.message.model = "<synthetic>";
    assert.ok(ask([answer(90, 200000), answer(1, 1000, { isSidechain: true }), synthetic]).send());
  },
  "guard: silent right after a compact": () => {
    assert.strictEqual(ask([answer(90, 200000), { type: "system", subtype: "compact_boundary" }]).send(), null);
  },
  "guard: says how old the checkpoint is, without promising": () => {
    const reason = (minutesAgo, body = "# Build X\nGoal") => {
      const d = dir();
      save(d, body, minutesAgo);
      const out = ask([answer(90, 200000)], { cwd: d }).send().reason;
      assert.doesNotMatch(out, /is safe/);
      return out;
    };
    assert.match(reason(91), /\("Build X"\) was saved 91 min ago, just before the last answer, so it should cover/);
    assert.match(reason(95), /newer work is not in it/);
    assert.match(reason(30), /after the last answer here, so probably by another session/);
    assert.match(reason(91, "Goal only"), /HANDOFF\.md was saved/);
    assert.match(reason(91, "Goal\n```sh\n# a comment\n```"), /HANDOFF\.md was saved/);
    const old = dir();
    save(old, "# Legacy", 91, "STATE.md");
    assert.match(ask([answer(90, 200000)], { cwd: old }).send().reason, /STATE\.md \("Legacy"\) was saved/);
    assert.match(reason(91, "# Bu\u001bild\r\nGoal"), /\("Build"\)/);
    assert.ok(reason(91, "# " + "h".repeat(200)).includes(`("${"h".repeat(80)}")`));
  },
  "path: git ignores the file, once, also from a worktree": () => {
    const d = repo();
    run(d, "-c", "user.name=t", "-c", "user.email=t@users.noreply.github.com", "-c", "commit.gpgsign=false", "commit", "-q", "--allow-empty", "-m", "x");
    const wt = path.join(tmp, "work tree");
    run(d, "worktree", "add", "-q", "-b", "wt", wt);
    assert.strictEqual(preparePath(wt), path.join(wt, "HANDOFF.md"));
    preparePath(wt);
    assert.strictEqual(preparePath(d), path.join(d, "HANDOFF.md"));
    save(wt);
    assert.strictEqual(run(wt, "status", "--porcelain"), "");
    const lines = fs.readFileSync(path.join(d, ".git", "info", "exclude"), "utf8").split("\n");
    assert.strictEqual(lines.filter((l) => l === "/HANDOFF.md").length, 1);
  },
  "path: plain folder works; a foreign HANDOFF.md is refused and kept": () => {
    const d = dir();
    assert.strictEqual(preparePath(d), path.join(d, "HANDOFF.md"));
    fs.writeFileSync(path.join(d, "HANDOFF.md"), "mine");
    save(d, "ours", 5, "STATE.md");
    assert.throws(() => preparePath(d), /not written by \/handoff/);
    assert.strictEqual(read(d, "HANDOFF.md"), "mine");
    assert.ok(exists(d, "STATE.md"));
  },
  "path: a tracked HANDOFF.md is refused and kept, in any spelling": () => {
    for (const spelling of ["HANDOFF.md", "handoff.md"]) {
      const d = repo();
      fs.writeFileSync(path.join(d, spelling), `${MARKER}\nshared`);
      run(d, "add", "-f", spelling);
      save(d, "ours", 5, "STATE.md");
      assert.throws(() => preparePath(d), /tracked by git/, spelling);
      assert.strictEqual(read(d, spelling), `${MARKER}\nshared`);
      assert.ok(exists(d, "STATE.md"));
    }
  },
  "path: renames our STATE.md and keeps its content, ignored by git": () => {
    const d = repo();
    save(d, "Goal: keep me", 5, "STATE.md");
    assert.strictEqual(preparePath(d), path.join(d, "HANDOFF.md"));
    assert.strictEqual(read(d, "HANDOFF.md"), `${MARKER}\nGoal: keep me`);
    assert.ok(!exists(d, "STATE.md"));
    const age = NOW - fs.statSync(path.join(d, "HANDOFF.md")).mtimeMs;
    assert.ok(Math.abs(age - 5 * MIN) < 2000, `the age is kept: ${age}`);
    assert.strictEqual(run(d, "status", "--porcelain"), "");
    // both ours: nothing is renamed over
    save(d, "older name", 1, "STATE.md");
    preparePath(d);
    assert.strictEqual(read(d, "HANDOFF.md"), `${MARKER}\nGoal: keep me`);
    assert.strictEqual(read(d, "STATE.md"), `${MARKER}\nolder name`);
  },
  "path: a STATE.md that is not ours stays and does not block": () => {
    const plain = dir();
    fs.writeFileSync(path.join(plain, "STATE.md"), "mine");
    const tracked = repo();
    save(tracked, "theirs", 5, "STATE.md");
    run(tracked, "add", "-f", "STATE.md");
    for (const d of [plain, tracked]) {
      const before = read(d, "STATE.md");
      assert.strictEqual(preparePath(d), path.join(d, "HANDOFF.md"));
      assert.strictEqual(read(d, "STATE.md"), before);
      assert.ok(!exists(d, "HANDOFF.md"));
    }
  },
  "path: a failing rename says so and loses nothing": () => {
    const d = dir();
    save(d, "Goal: keep me", 5, "STATE.md");
    for (const call of ["copyFileSync", "unlinkSync"]) {
      const real = fs[call];
      fs[call] = () => {
        throw new Error("EPERM");
      };
      try {
        assert.throws(() => preparePath(d), /could not rename[\s\S]*EPERM/, call);
      } finally {
        fs[call] = real;
      }
      assert.strictEqual(read(d, "STATE.md"), `${MARKER}\nGoal: keep me`);
    }
  },
  "path: a HANDOFF.md that appears during the rename is not overwritten": () => {
    const d = dir();
    save(d, "Goal: old", 5, "STATE.md");
    const real = fs.copyFileSync;
    fs.copyFileSync = (from, to, flags) => {
      fs.writeFileSync(to, "someone else's");
      real(from, to, flags);
    };
    try {
      assert.throws(() => preparePath(d), /could not rename[\s\S]*EEXIST/);
    } finally {
      fs.copyFileSync = real;
    }
    assert.strictEqual(read(d, "HANDOFF.md"), "someone else's");
    assert.strictEqual(read(d, "STATE.md"), `${MARKER}\nGoal: old`);
  },
  "tracked: any spelling counts, also with literal pathspecs": () => {
    const d = repo();
    for (const name of ["state.md", "handoff.md"]) {
      fs.writeFileSync(path.join(d, name), `${MARKER}\ninjected`);
      run(d, "add", "-f", name);
    }
    save(d, "injected");
    save(d, "injected", 5, "STATE.md");
    for (const vars of [{}, { GIT_LITERAL_PATHSPECS: "1" }]) {
      withEnv(vars, () => {
        assert.strictEqual(load({ source: "clear", cwd: d }), null);
        assert.throws(() => preparePath(d), /tracked by git/);
      });
    }
  },
  "tracked: fails closed when git cannot list files": () => {
    const d = repo();
    save(d);
    fs.writeFileSync(path.join(d, ".git", "index"), "garbage");
    assert.strictEqual(load({ source: "clear", cwd: d }), null);
    assert.throws(() => preparePath(d), /git could not say/);
    fs.rmSync(path.join(d, "HANDOFF.md"));
    save(d, "Goal: X", 5, "STATE.md");
    assert.strictEqual(load({ source: "clear", cwd: d }), null);
    assert.throws(() => preparePath(d), /git could not say/);
    assert.ok(exists(d, "STATE.md") && !exists(d, "HANDOFF.md"), "not renamed");
  },
  "locate: fails closed when git cannot read the repository": () => {
    const d = dir();
    fs.writeFileSync(path.join(d, ".git"), "garbage");
    const sub = path.join(d, "sub");
    fs.mkdirSync(sub);
    for (const cwd of [d, sub]) {
      save(cwd);
      assert.strictEqual(load({ source: "clear", cwd }), null);
      assert.throws(() => preparePath(cwd), /cannot read the repository/);
    }
  },
  "hooks: broken input exits 0 without output": () => {
    for (const mode of ["load", "guard"]) assert.deepStrictEqual(script(mode, "{oops"), [0, ""]);
  },
  "script: load, guard and path answer on stdout": () => {
    const d = dir();
    save(d);
    const [loadStatus, text] = script("load", JSON.stringify({ source: "clear", cwd: d }));
    assert.strictEqual(loadStatus, 0);
    assert.match(text, /^Checkpoint from an earlier session[\s\S]*Goal: X$/);
    const [guardStatus, json] = script("guard", JSON.stringify(ask([answer(90, 200000)]).input));
    assert.strictEqual(guardStatus, 0);
    assert.strictEqual(JSON.parse(json).decision, "block");
    assert.match(JSON.parse(json).reason, /^Held once/);
    assert.deepStrictEqual(script("path", "", d), [0, path.join(d, "HANDOFF.md") + "\n"]);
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
