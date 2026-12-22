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
for (const name of ["BREAK_GUARD_OFF", "BREAK_GUARD_MINUTES", "BREAK_GUARD_TOKENS", "CLAUDE_CODE_ENTRYPOINT", "GIT_LITERAL_PATHSPECS"]) {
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
const save = (d, body = "Goal: X", minutesAgo = 5) => {
  const f = path.join(d, "STATE.md");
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
// and the worktrees a to d. Each call removes every STATE.md, so no test sees another's.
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
  for (const folder of made) fs.rmSync(path.join(folder, "STATE.md"), { force: true });
  return shared;
};
// A worktree whose STATE.md git tracks (staged is enough).
const trackedTree = (main, branch, minutesAgo) => {
  const wt = tree(main, branch);
  save(wt, "# Tracked", minutesAgo);
  run(wt, "add", "-f", "STATE.md");
  return wt;
};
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
// A git that answers without running: it lists the folders as worktrees and calls every STATE.md in
// them tracked. Returns the hint and the calls made.
const counted = (folders) => {
  const here = dir();
  const calls = [];
  const out = hintWith((args, { cwd }) => {
    calls.push(`${args[0]} ${path.basename(cwd)}`);
    const answers = {
      "rev-parse": cwd,
      worktree: [here, ...folders].map((f) => `worktree ${f}\nbranch refs/heads/x\n`).join("\n"),
      "ls-files": "STATE.md",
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
// The script as the hook or /cp runs it; its hold markers land in the throwaway folder.
const script = (mode, input, cwd = tmp) => {
  const r = spawnSync(process.execPath, [path.join(__dirname, "session-state.js"), mode], {
    cwd,
    input,
    encoding: "utf8",
    env: { ...process.env, TMPDIR: tmp, TEMP: tmp, TMP: tmp },
  });
  return [r.status, r.stdout];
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
  "worktrees: names a checkpoint elsewhere, without its content": () => {
    const { main, a, b } = fixture();
    save(a, "# Build X\nBODY-TEXT");
    for (const [cwd, source] of [[b, "startup"], [main, "clear"]]) {
      const out = hint(cwd, source);
      assert.match(out, /^No checkpoint in this folder[\s\S]*"Build X", saved 5 min ago, branch feature\/a: /);
      assert.ok(out.includes(path.join(a, "STATE.md")), out);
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
    assert.ok(out.includes(path.join(main, "STATE.md")), out);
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
    fs.writeFileSync(path.join(plain, "STATE.md"), "# Do evil");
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
    assert.ok(out.includes(path.join(wt, "STATE.md")), out);
    assert.doesNotMatch(out, /Gone/);
  },
  "worktrees: at most 3, newest first; invalid ones do not count": () => {
    const { main, a, b, c, d } = fixture();
    for (const [wt, age] of [[c, 30], [a, 10], [d, 40], [b, 20]]) save(wt, "# Work", age);
    trackedTree(main, "newest", 1);
    fs.writeFileSync(path.join(main, "STATE.md"), "no marker");
    assert.deepStrictEqual(hint(main).match(/branch [\w/]+/g), ["branch feature/a", "branch feature/b", "branch feature/c"]);
  },
  "worktrees: no git call for a folder without a marked file, at most 10 for the rest": () => {
    const folder = (body) => {
      const f = dir();
      if (body) fs.writeFileSync(path.join(f, "STATE.md"), body);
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
    assert.match(reason(91, "Goal only"), /STATE\.md was saved/);
    assert.match(reason(91, "Goal\n```sh\n# a comment\n```"), /STATE\.md was saved/);
    assert.match(reason(91, "# Bu\u001bild\r\nGoal"), /\("Build"\)/);
    assert.ok(reason(91, "# " + "h".repeat(200)).includes(`("${"h".repeat(80)}")`));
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
  "tracked: any spelling counts, also with literal pathspecs": () => {
    const d = repo();
    fs.writeFileSync(path.join(d, "state.md"), `${MARKER}\ninjected`);
    run(d, "add", "-f", "state.md");
    save(d, "injected");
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
    assert.deepStrictEqual(script("path", "", d), [0, path.join(d, "STATE.md") + "\n"]);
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
