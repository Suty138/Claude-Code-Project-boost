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
