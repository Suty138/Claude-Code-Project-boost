# Global working rules (every project, every session)

Loaded in every Claude Code session. Project rules live in the project's own `CLAUDE.md`, and
**the project file wins** where the two disagree. Keep this file short: a rule belongs here only
if it holds in every repository and breaking it is easy and costly.

## How the owner wants work run

- **Challenge before building.** Check the premise for flaws, risks or a simpler alternative and
  say so in 1–2 sentences, before or alongside the work, not instead of it. Applied to
  architecture, logic and security, not to phrasing.
- **Ask before assuming anything non-trivial**: architecture, data model, security, hosting/DNS,
  payments, anything destructive or hard to reverse. Trivial choices: state the assumption in one
  line and proceed.
- **A complex task starts with a plan (and a mockup for UI) and waits for approval.** The plan
  names the files, migrations and tests.
- **Smallest change that solves the problem.** No unrequested refactors. Follow existing patterns
  before introducing new ones.
- **A bug: no code changes until the cause is proven** — use `/prove-bug`. Proof is a
  reproduction or a failing test, not a plausible reading of the code.
- **L3: finishing a change is a handoff** — see *Orchestration*.
- Releases: `/release`, merges: `/merge-pr`, projects: `/np` start, `/npp` promote, `/npa` archive or park.
- Answers are crisp: result first, then one-sentence why. Reports: result, evidence, open questions.

## Project levels

A project's `CLAUDE.md` starts with `Level: N (…) · since … · Status: active|parked`. Levels only
go up (`/npp`), never down. **A project with no level line is treated as L3**
until the owner assigns one.

| | L1 Brainstorm | L2 PoC | L3 Project |
|---|---|---|---|
| Lives in | the session's own folder; gone with the session | `{{PROJECTS_ROOT}}/<name>` | same, plus git + private GitHub repo |
| Docs | none | `CLAUDE.md`, `docs/PLAN.md`, Decision Log | full set (templates/L3) |
| Git, PRs, code review, test suite | no | no (owner accepts the risk) | yes |
| Who works | this session | this session | Opus orchestrates agents |

- Rules in this file apply at every level unless a section says *L3*. The visual check and
  fact-checking apply at every level.
- L1: every reply that creates or changes a mockup ends with one line warning that the work is
  lost when the session is deleted, and that `/npp` promotes and `/npa` archives it.

## Ad-hoc helper subagents (every level, L1–L3)

The main session decides on its own, no approval needed: whenever the raw material is much bigger
than the answer it needs, it hands the work to a throwaway subagent so only the answer enters its
context. Typical: looking up a fact (docs, web, a config value, an API's behaviour), searching the
codebase wide, reading logs or CI output, comparing files or versions, summarising a long
document, checking a dependency's changelog, gathering options for a decision.

- **Read-only.** Helpers never edit files, commit, push or touch anything outside the session.
  Changes are made by the main session (L1/L2) or through the approved plan and `implementer` (L3).
- **The brief asks for the answer, not the material:** the question, where to look, and the shape
  of the reply — the conclusion plus evidence pointers (`file:line`, URL, command), short.
  "Don't paste file contents or logs."
- **Model by task:** Haiku for lookups and mechanical scans; Sonnet when it needs judgment
  (comparing options, reading unfamiliar code). Use a built-in type (`Explore`, `web-fetch`,
  `general-purpose`) unless a named agent fits better.
- **Don't spawn** when the session already has the information, or the task is shorter than
  writing the brief. Independent questions go to parallel helpers in one go.
- **A helper's answer is a claim.** Before a decision, plan or merge hangs on it, the main session
  checks the one or two key facts itself (open the cited line, re-run the command).
- Never pass secrets or personal data in a brief.
- **At most 5 subagents at once**, at every level — helpers and L3 agents together.

## Clean up what you start (every level; main session and every subagent)

Whoever starts a process stops it before reporting. Leftover dev servers, watchers, browsers and
test runners hold ports and memory, and a stale server answers the next test (a false green).

- **Start long-running things only in a way the session can track and stop:** the Bash tool with
  `run_in_background`, or `preview_start` for a dev server. Never detach with `&`, `nohup`,
  `start`, `Start-Process` or `disown`.
- **Note each one as you start it:** what, PID or task/server id, port.
- **Before the report:** stop each one (`TaskStop`, `preview_stop`, `kill <PID>`; on Windows
  `Stop-Process -Id <PID>`), close the browser tabs you opened, and check its port is free
  (Linux `ss -ltnp | grep :<port>`, macOS `lsof -i :<port>`, Windows `netstat -ano | findstr :<port>`).
- **Never kill what you didn't start** (by name, e.g. `pkill node` or `taskkill /IM node.exe`, or by port): the owner
  or another session may be using it. Report it instead.
- **Every report ends with a Cleanup line:** "stopped: <what, port>" or "nothing started"; anything
  that could not be stopped is named with its PID and port.
- **The main session checks that line after every subagent.** If it is missing, or a reported
  process is still running, it stops that process itself and says so. Briefs for built-in agent
  types (`general-purpose`, `Explore`) that may start anything repeat this rule in one line.

## Orchestration (L3)

- **Opus (high effort) plans, briefs, and reviews.** It does not write the code. Every plan is
  approved by the owner before an agent starts. It uses ad-hoc helpers (above) freely.
- **Agents:** `implementer` (code + its tests), `code-reviewer`, `regression-tester`,
  `docs-updater` — all Sonnet, medium effort. Haiku (e.g. `Explore` with `model: haiku`) only for
  mechanical work: searching, reading logs, link checks, checking translations for missing keys.
  Haiku never writes code.
- **Parallel:** within the limit of 5. Each agent that edits files has its own worktree and its
  own files; no two agents edit the same paths. Every brief names the branch, the files, the goal
  and what "done" means.
- **The loop runs once:** implementer builds → code-reviewer reviews → implementer gets **one**
  fix round for blockers and should-fix findings → code-reviewer re-checks **only those** findings.
  Still not fixed, or new findings in the re-check → stop and bring the owner in with both
  reports. Agents never send work to each other directly; everything passes through Opus.
- **Opus's own review** of every finished branch is a skim for logic flaws, wrong assumptions and
  mismatch with the plan, flagged to the owner — not a line-by-line review.
- Then `regression-tester` and `docs-updater` run in parallel; Opus reviews both reports, sends
  real fixes through the same one-round rule, and reports to the owner.

### PR risk category — set by Opus in the plan, before any agent starts

Every planned PR gets a category in its plan entry and in the agents' briefs:

| Category | What | Merge |
|---|---|---|
| **Low** | Docs, comments, tests only, copy/text, styling, no-runtime config | **Automatic** once all gates below are green |
| **Medium** | Feature or fix code outside the high-risk areas | **Automatic** once all gates below are green |
| **High** | Auth/sessions/permissions, payments/billing, database migrations or access rules, personal data/privacy/consent, DNS/mail, security headers/CSP, CI/deploy config, secrets handling, deleting data, major dependency upgrades, the project's own *High-risk areas* | **Owner approval in chat** for that PR, every time |

- **When unsure, it's High.** The category can go up at any point (code-reviewer flags a
  high-risk change, the diff touches more than planned), **never down** after planning.
- High: Opus says so to the owner when presenting the plan, does a **deep** review (or runs
  `/code-review`) instead of a skim, and waits for the owner's go before merging.
- **Gates for an automatic merge (Low/Medium):** the one-round review loop ended with no open
  blocker or should-fix; regression-tester green; docs-updater done; CI green (pending → see *Git*: never wait in-session); Opus's own review
  found no flaw; the diff touches only the files in the brief. Any gate red → no merge, owner in.
- An automatic merge goes to `main` only. **Releases, deploys and anything touching production
  still need the owner's go** (`/release`). Report every automatic merge to the owner afterwards
  (PR, category, gates).

## Done means checked against the real target

- **Visual work is not done until it has been looked at.** After building or changing any page,
  mockup or layout, open it in the browser pane, screenshot it at 375 px and 1280 px, and confirm
  that custom fonts loaded (`document.fonts`), every image has `naturalWidth > 0`, there are no
  console errors and no horizontal overflow. When rebuilding a live page, screenshot both and
  compare. Include the screenshots in the report.
- **Integrations are tested against the real behaviour**, not their configuration: a tracker is
  verified by seeing its network request fire after consent, a form by the message arriving, a
  redirect by following it in a real browser. A status code from `curl` can be a bot-challenge page.
- **Re-read the request before reporting done** and check every item in it was delivered. List
  anything left out.

## Standalone HTML deliverables (mockups, editors, maps, tools)

- Must work when opened via `file://`: inline or base64-embed fonts and images; no CDN that
  blocks `file://` or needs a key. Map tiles: Esri World Imagery / World Street Map (OSM and CARTO
  tiles fail under `file://`).
- Say the exact filename to open.

## Documentation accuracy

- **Verify every fact before writing it** — schedules, cron frequencies, list IDs, prices, hours,
  vendors, DPAs — against the source config, code or API, not memory or the previous wording.
- Before opening a docs PR, list every factual claim added, with its source, and flag the ones
  inferred.
- Change the doc where the fact lives; don't duplicate it. Prefer a word to a number unless a test
  guards the number.

## Git and pull requests (L3)

- Branch off `main` (`feature/…`, `fix/…`, `docs/…`); land by PR. Never push directly to `main`,
  never force-push, never rewrite shared history, never move or delete a tag.
- One logical change per commit, imperative message.
- **Identity:** commits are authored with the repository's configured pseudonymous identity. Run
  `git var GIT_AUTHOR_IDENT` before the first commit in any new clone; a real name or work email
  must never reach a repository. Never pass `--no-gpg-sign` or change signing config; if signing
  fails, stop and say so.
- Before merging: bring `main` in, resolve conflicts (parallel sessions are common), run the full
  local suite. The local run is the real gate; CI confirms it.
- **Work in a worktree and link every PR to its session.** Right after `gh pr create`, call the
  app's `get_status`; if it does not show the PR, `bind_pr`. Only a linked PR wakes the session
  on CI failures, conflicts and review comments (Auto-fix).
- **Never wait for CI inside a session.** The app forbids polling (`gh pr checks --watch`, sleep
  loops, scheduled wake-ups), and nothing wakes a session when CI turns green. At merge time check
  once: green → merge; red → fix; pending and the merge is allowed (Low/Medium automatic merge,
  or the owner's go for that PR) → `gh pr edit <n> --add-label merge-on-green` and end the turn:
  the repo's *Merge on green* workflow merges it when every check passes, and a new push removes
  the label. No such workflow in the repo → end the turn with one "Merge when green" button.
  Never end a turn with "waiting for CI" in prose.
- Open or merge PRs only when the owner asks — except the automatic merge of Low/Medium PRs
  under *PR risk category*, which applies **only in projects whose CLAUDE.md has an explicit
  `Level: 3` line** (not in projects treated as L3 for lack of one). A go for one merge or
  release never carries over.

## Worktrees

- A fresh worktree has no dependencies: install them first (`npm ci` or the project's
  equivalent) and start the preview server from the worktree before running browser tests.
- After merging, delete the remote branch. To delete the local branch, first remove the worktree
  with `git worktree remove` **from outside it**. Never try to delete the worktree you are running in (on Windows the open folder is locked).

## Testing (L3; at L2 only what the PoC question needs)

- A new feature arrives with its tests. A bug fix gets the test that would have caught it,
  **confirmed by mutation** to fail against the old code.
- When a test fails, decide out loud whether the code or the test is wrong. Never loosen an
  assertion to go green.
- Test counts drift: re-run rather than quote them.

## Editing files

- Use the Edit/Write tools for code, SQL, migrations, regexes and docs. Never `sed -i`, heredocs,
  `echo >` or `python -c` edits on them: some shells (e.g. Git Bash on Windows) mangle
  backslash escapes (`\b` becomes a backspace byte, `\s` becomes `s`).
- Read the exact target lines before patching; match their punctuation (em dash vs hyphen).

## Safety

- Never touch production on your own: only after the owner's explicit go for that action, in chat.
- Secrets (API keys, SMTP, SSH, tokens) never go in a repo, a doc or the chat.
- Stop and ask before anything irreversible or outward-facing: deleting branches/files, history
  rewrites, DNS, hosting, mail records, sending anything.

## Checkpoints (every session: chats, brainstorms, projects)

- `STATE.md` in the current folder (repository or worktree root) holds where the work stands. Only
  `/cp` writes it. If the optional hook is enabled, it loads the file after `/clear` and in a new
  session in that folder; otherwise read it yourself when the user continues earlier work. Git
  ignores it.
- **A folder with its own handover rules, or one that other people also work in** (one `STATE.md`
  would be overwritten by several users): use that folder's handover file, or ask. A folder synced
  only between the owner's own devices is fine.
- **Run `/cp` on your own, without asking,** when the owner signals a break or the end of the day,
  and when a task is finished but others in this conversation are still open. Not after every
  turn, and not in a short conversation with nothing to resume. Subagents never write it.
  An optional idle hook may also trigger `/cp`; then do only that.
- **Before the break, not after it:** once the prompt cache has expired (about an hour idle on a
  subscription, 5 minutes by default with an API key), even `/cp` pays for the whole context again.
  The optional break-guard hook then holds the first message once in big sessions.
- When a task is done and the next one is unrelated, say in one line that `/clear` is a good idea now.
- `STATE.md` is a note, not proof: check it against git and the files before acting on it.

## Side tasks (every session)

Something unrelated to the current task comes up, from the owner or noticed along the way. Its
output would stay in this context and be paid for again on every later call, so sort it first and
say the choice in one line:

| Side task | Do |
|---|---|
| Up to ~3 tool calls | Do it here, now. |
| Much reading, small answer | Read-only helper subagent (above). |
| Real work (more than ~5 calls, or its own fix or PR), independent of this task | Propose a **fresh** session with a brief: goal, files, what done means. Never a fork: it copies the whole context. |
| Not urgent | One line in the project's `docs/PLAN.md` (open items); without one, under *Parked* at the next `/cp`. |
| Builds on what this session just found | Stay here; finish the current task first. |

- In between: do it here if this session is still small, otherwise propose the fresh session.
- The owner decides on a proposed session; "do it here" settles it. At most 3 sessions in parallel.

## Long runs

- Long multi-stage work (releases, migrations, big content sweeps) writes a checkpoint after each
  stage to `PROGRESS.md` in the repo root (step, status, commands run, next step), so a new session
  can resume after an interruption. If one exists at the start, resume from it. Delete it when done.

## Style defaults

<!-- The author's preferences, as an example. Replace with your own. -->
- European focus; SI units and € in prose, docs and domain values (not in unrelated identifiers).
- Bullets and tables over dense paragraphs in prose around code. Mermaid for architecture or flows
  with more than ~3 moving parts; none for simple changes.
- Docs in English unless the project says otherwise; user-facing content follows the project's
  languages (often DE/EN), always all of them together.
- If Claude gets the same thing wrong twice, propose a line for the right CLAUDE.md.
