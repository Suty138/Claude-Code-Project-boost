# Claude Code: level-based project workflow

Stop rewriting `CLAUDE.md`, `PLAN.md` and review docs for every new project. This kit gives
[Claude Code](https://claude.com/claude-code) a project lifecycle with three levels. Each level
gets exactly the files and rules it needs, and projects only move **up** a level.

| | **L1 Brainstorm** | **L2 PoC** | **L3 Project** |
|---|---|---|---|
| For | Exploring ideas, quick mockups | Proving one question | Building it for real |
| Lives in | The session's own folder; gone with the session | `<projects root>/<name>` | Same, plus git and a private GitHub repo |
| Docs | None | `CLAUDE.md`, `docs/PLAN.md`, Decision Log | Full set: plan, decisions, changelog, reviews, guides, release runbook |
| Git, PRs, reviews | No | No | Yes |
| Who works | The session | The session | Opus plans and reviews; Sonnet agents build, test, review and document |

## Commands

| Command | What it does |
|---|---|
| `/np` | **New project.** Run it as the first thing in a new session. Asks the level and sets it up. L2 can start from an archived idea. `/np status` shows the level and template version. |
| `/np update` | **Update** an older project's template-derived files to the current template version, step by step, never overwriting your content. |
| `/npp` | **Promote** one level up (L1 → L2 → L3), after gate questions. Never goes down. |
| `/npa` | **Archive.** An L1 brainstorm goes to `<projects root>/_ideas/`; an L2/L3 project is parked with a "where we stopped" note. Then the session archives itself: the state lives in files, not the chat. |
| `/npa resume` | From **any** session: lists every parked project and unused idea, and picks one up. |
| `/handoff` | **Handoff.** Saves where the work stands to `HANDOFF.md`, in any session, so you can clear or close it and carry on cheaply, or so another person can pick it up. See [Checkpoints and the break guard](#checkpoints-and-the-break-guard-every-level). |
| `/cp` | Short name for `/handoff`. |

### Promotion gates

- **L1 → L2:** which one idea goes forward (and why the others were dropped), what the PoC must
  prove and what evidence settles it, type, audience, languages, folder name.
- **L2 → L3:** did the PoC answer its question (with evidence), stack and hosting, what happens to
  the PoC code (base / reference / thrown away), high-risk areas, the GitHub repo.

Creating or promoting to L3 also asks which guides the project will need (design, style, voice,
competitor analysis, monetization, tech stack). The choice only becomes unticked items in Phase 0
of the plan; the guides are written later, before Phase 1 code.

Every promotion, park and resume adds a row to the project's Decision Log.

### Keeping older projects current

Each project's `CLAUDE.md` carries a `Templates: N` line under the `Level:` line. When the
templates change, `templates/UPGRADES.md` gets a new numbered step (what changed, what to do, how
to tell it is already there). `/np update` lists the steps above the project's number, applies the
ones you pick, skips what is already present, and never overwrites your content: a file that
exists but differs is shown as a diff and you decide. The number it writes back is the highest step reached with no
gap, so a step you leave unpicked holds it back until you apply it. At L2 it edits in place; at L3
it opens a PR on a `docs/template-update-<version>` branch. Changes to the global rules reach you when you update
`~/.claude`, not through `/np update`.

## Ad-hoc helper subagents (every level)

At any level, the main session may spawn short-lived, read-only subagents on its own whenever the
raw material is much bigger than the answer it needs: a fact lookup, a wide code search, logs, a
long document. Only the answer, with evidence pointers, comes back, which keeps the main context
small and saves tokens. Haiku does lookups and Sonnet does judgment calls. Key facts are
spot-checked before anything depends on them. At most **5 subagents** run at once.

**Cleanup:** whoever starts a dev server, watcher, browser or test runner stops it before
reporting. Long-running processes are started only in ways the session can stop
(`run_in_background`, `preview_start`), never detached. Every report ends with a *Cleanup* line,
and the main session checks it after each subagent. Nobody kills a process they didn't start.

## Checkpoints and the break guard (every level)

`/handoff` (alias `/cp`) writes a short note (status, files, decisions, next action, parked work)
to `HANDOFF.md`, from what is already in the conversation. The layout is the same in both of its
two situations. The folder's own instructions (`CLAUDE.md`, `AGENTS.md` or similar) always win.

| | **Private** | **Shared** |
|---|---|---|
| When | Your own project or a chat, including a folder synced only between your own devices | The folder has handoff rules, or other people work in it |
| File | `HANDOFF.md` in the repository or worktree root, otherwise the current folder | The project's shared `HANDOFF.md`, or what the instructions name |
| Git | Ignored | Left to the folder's rules |
| Existing content | Replaced; unfinished other work is kept under *Parked* | Merged; other people's entries are kept, and the file is never deleted |
| Loaded by the hooks | Yes: its first line is the marker `<!-- cp:state -->` | No: it has no marker |

In a shared folder, if someone else is editing or the sync may be out of date, `/handoff` leaves the
file alone and writes a dated note under `Updates/` next to it. It does not overwrite a
`HANDOFF.md` that git tracks or that it didn't write as its private file: it stops or asks. When everything is finished, it
deletes its private file.

`STATE.md` is the older name of the private file. One that carries the marker and that git doesn't
track is still loaded (of the two files, the newer wins) and is renamed or merged into `HANDOFF.md`
at the next `/handoff`.

**Known limit:** git silently overwrites ignored files. If you check out or merge a branch that
tracks a `HANDOFF.md`, your private one in that folder is replaced without a warning.

Four optional hooks in `hooks/session-state.js` go with it (the installer prints the
`settings.json` snippet):

- **Loader** (`SessionStart`): after `/clear` and in a new session in the same folder, hands
  the private `HANDOFF.md` to Claude as a note to check, not as instructions. It loads only a file
  that starts with the marker and that git doesn't track, and cuts a very long one. If there is none to load here, it names up
  to three such checkpoints from the repository's other worktrees (main checkout included), newest
  first, with title, age, branch and path, never the rest of the file.
- **Break guard** (`UserPromptSubmit`): after a long break in a big session the prompt cache has
  expired, so the next message pays for the whole context again. The guard holds that message
  **once** and tells you how old the checkpoint is: `/clear` and send it, or send it again to
  continue where you are.
- **Idle checkpoint** (`Stop` with `asyncRewake`, and `SessionEnd`): after a turn it counts down in
  the background. When a big session has had no input for 50 minutes, it wakes Claude once to run
  `/handoff` and nothing else, while the cache is still warm. The `SessionEnd` hook cancels the countdown
  when the session ends or is cleared, so **keep both hooks or neither**.

The idle checkpoint and the break guard fit together: one saves the work before the cache expires,
the other holds your first message afterwards so you can `/clear` and continue from that file.

**Checkpoint before the break, not after it:** once the cache has expired, `/handoff` itself pays for
the whole context. The cache lasts about an hour on a subscription and 5 minutes by default with an
API key.

The guard and the idle checkpoint are set with environment variables, for example in the `env` block of
`~/.claude/settings.json`:

```json
"env": {
  "BREAK_GUARD_MINUTES": "60",
  "BREAK_GUARD_TOKENS": "150000"
}
```

| Variable | Default | Meaning |
|---|---|---|
| `BREAK_GUARD_MINUTES` | 60 | How long the break must be. With an API key, consider 5. |
| `BREAK_GUARD_TOKENS` | 150000 | How big the context must be. |
| `BREAK_GUARD_OFF` | not set | `1` switches the guard off. |
| `IDLE_CP_MINUTES` | 50 | How long without input before the checkpoint. Keep it inside the cache lifetime. |
| `IDLE_CP_TOKENS` | 150000 | How big the context must be. |
| `IDLE_CP_OFF` | not set | `1` switches the idle checkpoint off. |

The guard stays silent for:

- commands such as `/clear` and `/handoff`, and automated messages (anything starting with `/`, `<`,
  `[` or `Another Claude session`, even if you typed it)
- sessions that schedule their own loops or tasks, and a prompt the session has already answered
- headless runs (`claude -p`), where nobody could send the message again
- short breaks, small contexts and a session that was just compacted

The idle checkpoint stays silent:

- while a background task other than a shell command is still running, such as a subagent. Shell
  tasks, such as a dev server, don't block it
- in sessions with a loop or schedule pending
- when the session is small or was just compacted, and in headless runs (`claude -p`)
- after its own checkpoint turn, until another turn has ended
- when you or Claude were active after the countdown started, or the session has ended
- when the private checkpoint was saved within the two minutes before the last answer: it already covers the work
- when the countdown ends far too late, for example because the computer slept

Its limits:

- The app has to stay open and the computer awake.
- It doesn't start after a turn you interrupted.
- In a permission mode that asks, `/handoff` waits for your approval, possibly until the cache is gone.
- A wait of 60 minutes or more never fires: the hook's `timeout` of 3600 seconds ends it first.
- With an API key the cache lasts 5 minutes by default, so 50 minutes is too late. Set
  `IDLE_CP_MINUTES` below 5, or leave these two hooks out.

When the idle checkpoint runs `/handoff`, nobody can answer: wherever the skill would ask, or is
unsure about a shared handoff, it writes nothing and says so.

### Using the handoff in another assistant

Copy `skills/handoff/SKILL.md` unchanged into the folder, or anywhere the assistant can read it, and
point to it from that folder's instructions, for example: "To save or hand over the work, follow
`SKILL.md` at <path>." Without the hooks nothing loads the file by itself, so ask the next
conversation to read `HANDOFF.md`. This has not been tried in a second assistant yet.

**Side tasks:** the global rules also tell Claude to sort unrelated work that comes up mid-task: do
it now, hand the reading to a helper, propose a fresh session with a brief, or note it for later.

## L3: orchestration and PR risk categories

At L3 the main session (Opus, high effort) plans and reviews. It doesn't write the code itself.

- **Agents** (Sonnet, medium effort): `implementer`, `code-reviewer`, `regression-tester`,
  `docs-updater`, `merger` (lands a PR in the background for `/merge-pr`). Haiku only does mechanical work such as searches, log reading and link checks.
  They share the limit of 5 with the helpers; each agent that edits runs in its own worktree, and
  no two agents edit the same files. `code-reviewer` and `regression-tester` can't use Claude
  Code's file-editing tools (`disallowedTools`), but they still have Bash, so their "change
  nothing" rule rests on their instructions as well.
- **The review loop runs once:** build → review → one fix round → re-check of those findings
  only. Anything still open brings the human back in. Agents never ping-pong with each other.
- **Every PR gets a risk category** in the plan:
  - **Low** (docs, tests, text, styling) and **Medium** (feature code outside risky areas) merge
    **automatically** once every gate is green: review, regression tests, docs, CI, Opus's own
    review, and the diff matches the brief.
  - **High** (auth, payments, migrations, personal data, DNS/mail, security headers, CI/deploy,
    secrets, data deletion, major upgrades) **always waits for the owner's approval**.
  - When unsure, it's High. The category can go up, never down.
  - Automatic merges only reach `main`. Releases and production always need an explicit go.

### Giving an agent skills

The shipped agents preload no skills (see `docs/decisions/Decision-Log.md`, D16). To add one, list
it under `skills:` in the agent's frontmatter. Claude Code injects the full text of each listed
skill into the agent at startup, not only its description. According to the Claude Code docs, a
skill that isn't installed is skipped, with a warning in the debug log. Add to the frontmatter:

```yaml
skills:
  - my-testing-skill
```

- **Per project:** copy the agent to that project's `.claude/agents/<name>.md` and edit the copy.
  It takes priority over the same-named agent in `~/.claude/agents`. Copy with
  `mkdir -p .claude/agents && cp ~/.claude/agents/implementer.md .claude/agents/` (Linux, macOS)
  or `New-Item -ItemType Directory -Force .claude\agents | Out-Null; Copy-Item "$HOME\.claude\agents\implementer.md" .claude\agents\`
  (Windows PowerShell). Don't edit the global copy: `install.sh` skips existing files, but
  `--force` overwrites it.
- **Do preload** know-how skills, such as a project's testing, translation or framework
  conventions.
- **Don't preload** skills that stop to wait for the owner, such as `/np`, `/release` and
  `/prove-bug`: a subagent can't ask the owner.
- **Cost:** each preloaded skill adds its full text to every run of that agent.

## What's in here

```
skills/
  np/ npp/ npa/          the lifecycle commands
  handoff/               save where the work stands to HANDOFF.md (private or shared)
  cp/                    short name for handoff
  merge-pr/              safe merges in the background (conflicts, tests, stacked PRs, L3 auto-merge)
  prove-bug/             no fix until the cause is proven with a failing test, then mutation-checked
  release/               end-to-end release that stops for an explicit go before production
agents/                  implementer, code-reviewer, regression-tester, docs-updater, merger
templates/L2/ L3/        the files /np and /npp create
templates/UPGRADES.md    numbered upgrade steps that /np update applies to older projects
claude-md/
  global.CLAUDE.md       goes to ~/.claude/CLAUDE.md: levels, orchestration, PR categories, working rules
  projects-root.CLAUDE.md  goes to <projects root>/CLAUDE.md: layout per level, your environment
hooks/bash-guard.js      optional PreToolUse hook that blocks in-place sed/heredoc edits and similar
hooks/session-state.js   optional HANDOFF.md loader, break guard and idle checkpoint; also used by /handoff
install.sh
CLAUDE.md, docs/         this repo's own project docs (it is itself an L3 project); not installed
```

## Install

Requirements: Claude Code and bash. Linux and macOS have bash built in; on Windows, use
[Git Bash](https://git-scm.com/downloads) (it comes with Git for Windows). L3 also needs `git` and
the [GitHub CLI](https://cli.github.com/) (`gh auth login`). The optional hooks need Node.js; `/handoff`
works without it, but then nothing loads `HANDOFF.md` by itself.

The argument is your **projects root**: the folder your L2/L3 projects will live in. It is
created if it doesn't exist.

**Linux / macOS** (Terminal):

```bash
git clone https://github.com/Suty138/Claude-Code-Project-boost.git
cd Claude-Code-Project-boost
./install.sh "$HOME/Projects"
```

**Windows** (Git Bash, not PowerShell or cmd):

```bash
git clone https://github.com/Suty138/Claude-Code-Project-boost.git
cd Claude-Code-Project-boost
./install.sh "D:/Code/Projects"    # forward or back slashes both work; quote paths with spaces
```

- The installer replaces `{{PROJECTS_ROOT}}` with your path, then copies skills, agents,
  templates and the hooks into `~/.claude`.
- It **never overwrites** existing files unless you pass `--force`, and it never overwrites a
  `CLAUDE.md`. If you already have one, the new rules land next to it as `CLAUDE.np-example.md`
  for you to merge by hand.
- It prints the `settings.json` snippet for the optional hooks rather than editing your settings.
  Keep only the ones you want.

### Upgrading an existing install

Running `install.sh` again without `--force` adds new files, such as the `handoff` skill, and keeps
every file you already have. The old `/cp` skill and hook would stay, and with the old hook even
`/handoff` still writes `STATE.md`. To get the new versions:

1. Pull the repository.
2. In `~/.claude`, move these aside (rename or back them up): `hooks/session-state.js`,
   `skills/cp/SKILL.md`, `skills/np/SKILL.md`, `skills/npp/SKILL.md`, `templates/UPGRADES.md` and,
   if it exists, `CLAUDE.np-example.md`.
3. Run `install.sh` again with the same projects root. It installs the missing files.
4. Merge the *Checkpoints* and *Side tasks* changes from `CLAUDE.np-example.md` into your
   `~/.claude/CLAUDE.md`, and carry over any edits of your own from the files you moved aside.
5. In each L3 project, run `/np update`.

`./install.sh "<projects root>" --force` is the shortcut, but it overwrites **every** installed
skill, agent, template and hook file with the repository's version, including ones you edited, and
any `CLAUDE.np-example.md`. It never overwrites a `CLAUDE.md`. Back up your edits first.

Then, after a first install:
1. Fill in the *Environment* section of `<projects root>/CLAUDE.md` (OS, installed tools).
2. Read `~/.claude/CLAUDE.md` and adjust it to how you work. It is opinionated: it challenges
   before building, requires visual checks for UI work, fact-checks docs, and so on.
3. Start a new Claude Code session and run `/np`.

## Things to know

- **L1 work is gone when you delete its session.** Every L1 reply that changes a mockup reminds
  you of this. Use `/npp` or `/npa` to keep it.
- **No git at L2** is a deliberate trade-off: speed over undo.
- **Commit identity:** at L3 the skill checks `git var GIT_AUTHOR_IDENT` before the first commit,
  and stops if it shows a real name or work email. For a pseudonymous setup, use your GitHub
  no-reply address (`<id>+<login>@users.noreply.github.com`).
- **Load-time context:** `/np`, `/npp` and `/npa` use the skill `` !`command` `` syntax to run
  checks on the current folder (such as its path and level line) while the skill loads, which saves
  tool round trips. The commands are bash and stay inside the current folder: according to the
  [Claude Code skills docs](https://code.claude.com/docs/en/skills), outside auto mode a load-time
  command that would need approval aborts the skill. Templates, upgrade steps and the lists of
  ideas and parked projects live elsewhere, so Claude reads or lists them when a step needs them,
  and Claude Code may ask you to approve that.
- Projects that existed before you installed this have no level line. They are treated as L3 for
  the rules, but **never auto-merge** until they get an explicit `Level: 3` line.

## Tests

```bash
node hooks/bash-guard.test.js          # shell guard tests
node hooks/session-state.test.js       # loader, break guard and idle checkpoint tests (needs git)
bash tests/install.test.sh             # installer against throwaway homes; skills' load-time commands
bash tests/scan-personal-data.sh       # personal-data scan of files, commit metadata and messages
```

CI runs all of them on Linux, macOS and Windows. To also scan for your own names, put one regex per
line in a git-ignored `.personal-patterns` file in the repo root (`#` starts a comment); the scan
uses it locally and never prints it.

## License

[MIT](LICENSE)
