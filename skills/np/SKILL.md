---
name: np
description: New project — run as the first thing in a new session. Asks the level (L1 Brainstorm, L2 PoC, L3 Project) and sets it up; L2 can start from an archived idea in _ideas. Also "/np status" and "/np update" (bring an older project's template files up to date). Promote with /npp, archive or park with /npa. Use when the user starts something new or says "new project", "bootstrap", "np", "update templates".
argument-hint: "[status | update | idea in a few words]"
model: sonnet
---

# /np — new project

Rules per level: `~/.claude/CLAUDE.md` → *Project levels*. Templates: `~/.claude/templates/L2/`,
`~/.claude/templates/L3/`. Archived ideas: `{{PROJECTS_ROOT}}/_ideas/`.
**Never overwrite an existing file.** `/np status` → say level and status and
`templates <stamp> of <current>` (see *Template version*), stop. `/np update` → *Update* below.

**Speed:** the checks on this folder are gathered below at load time. Don't run `ls`, `cat` or
`find` to rediscover them, don't read the global CLAUDE.md, read templates only when a step needs
them, and ask everything in as few `AskUserQuestion` calls as possible.

## Context (gathered when the skill loaded)

- Working directory: !`pwd`
- Level line: !`grep -m1 '^Level:' CLAUDE.md 2>/dev/null || echo "none"`
- Templates line: !`grep -m1 '^Templates:' CLAUDE.md 2>/dev/null || echo "none"`
- Git: !`git rev-parse --is-inside-work-tree 2>/dev/null || echo "no git"`
- Files here: !`ls -A 2>/dev/null | head -15 | tr '\n' ' '; echo`

## Current level

- `Level:` line present → that is the level (only source of truth).
- No line, directory is the session's own temporary folder (not under `{{PROJECTS_ROOT}}`, no git)
  → nothing started yet (or L1).
- A project folder with a `CLAUDE.md` but no level line → ask the owner; don't guess.

## Template version

Upgrade steps are in `~/.claude/templates/UPGRADES.md`, newest last. **Current version M = the
highest step number.** A project's `Templates: N` line (directly under `Level:`; missing = 0) says
which steps it has. New L2/L3 projects and `/npp` write `Templates: M` (the template's `{{N}}`).

Read that file when a step needs it: `/np status`, `/np update`, and writing the stamp for a new
L2/L3 project.

If `UPGRADES.md` is missing, don't guess M: say so, tell the owner to run `install.sh --force` and
ask. Don't write a `Templates:` line or run `/np update`.

## Start

1. **Fresh start?** From the context above: a level line, or files beyond the session's own
   setup → say so and offer `/npp` or `/np status` instead.
2. **Archived ideas** (not for `status` or `update`): run this with the Bash tool; it lists the
   newest first, and no entries means there are no ideas.

   ```bash
   ( cd "{{PROJECTS_ROOT}}/_ideas" 2>/dev/null && for d in $(ls -t | head -5); do echo "  - $d: $(head -1 "$d/IDEA.md" 2>/dev/null)"; done; echo "  (end)" )
   ```
3. **One `AskUserQuestion`** with:
   - **Level:** L1 Brainstorm (ideas and mockups; gone with the session) · L2 PoC (folder in
     `{{PROJECTS_ROOT}}`, plan + decision log, no git) · L3 Project (git, full docs, Opus plans and
     agents build).
   - Only if archived ideas exist: **"If L2 — start from an archived idea?"** with up to 3 of the
     newest as options plus "Fresh".

### L1 Brainstorm

- Stay in the session's own folder: no folder under `{{PROJECTS_ROOT}}`, no docs, no git.
- Explore options side by side, quick standalone-HTML mockups (the visual check still applies),
  challenge the idea.
- Every reply that creates or changes a mockup ends with:
  *"Level 1: this lives only in this session. `/npp` promotes it, `/npa` archives it."*

### L2 PoC

1. If an idea was chosen, read only its `IDEA.md`.
2. **One `AskUserQuestion`**, skipping what is known (from the idea or the user's words). Offer
   concrete suggestions as options so the owner can click instead of type ("Other" stays open):
   - **Folder name:** 1–2 suggestions derived from the idea.
   - **Type:** app / website / tool / document.
   - **Languages:** EN · DE + EN · NL + EN.
   - **PoC question** (what must it prove, and what evidence settles it): 2 suggested questions.
3. Read `CLAUDE.md`, `docs/PLAN.md` and `docs/decisions/Decision-Log.md` under
   `~/.claude/templates/L2/` (all three in one go, in parallel; one missing → say so and ask, don't
   invent its content). Create `{{PROJECTS_ROOT}}/<name>` (exists → stop and ask; always quote the
   path) and write the three files with `Write` — fill `{{PROJECT_NAME}}`, dates, `{{N}}`
   (= M, see *Template version*) and what the answers give; leave the rest as visible `{{…}}`. Never invent commands, hosts, prices or dates.
4. From an idea: copy its mockups and assets into the folder (`cp`, list what was copied), write
   PLAN §2 *Where it came from* and Decision Log D1 from its `IDEA.md`, and append
   `Used for <name> on <date>.` to that `IDEA.md`. Leave the idea folder in place.
5. `change_directory` to the folder. No git, no code review, no test suite unless the PoC
   question needs one.

### L3 Project

1. **Model check:** planning runs on Opus, high effort. Otherwise ask the owner to switch (or use
   the app's model/effort tools with their OK) before planning.
2. Ask (one `AskUserQuestion`): folder name (= GitHub repo name); type and stack; does it deploy
   and where; which high-risk areas apply (auth, payments, migrations, DNS/mail, personal data).
   Then a **separate** `AskUserQuestion` (the first is full) on one topic, **"Which guides will
   this project need?"**, as two `multiSelect` questions; picking none is fine:
   - **Product:** Design (how the UX should look and feel) · Style (colours, fonts, logo) ·
     Voice (tone, wording, languages).
   - **Business & tech:** Competitor analysis (who else solves this, how we differ) ·
     Monetization (free or paid; how and what to charge) · Tech stack (language, framework,
     architecture, hosting, licensing).
3. Create the folder, copy `~/.claude/templates/L3/` (no `Release-Runbook.md` if it doesn't
   deploy), fill as in L2 (including `Templates: M`). Add a `.gitignore` for the stack that includes
   `/HANDOFF.md` and `/STATE.md` (the private `/handoff` file and its older name, never committed; a
   `.gitignore` already there gets the lines appended), before the first commit, and a CI workflow running the test
   command (stub if no code yet), with `name: CI` (the template's
   `.github/workflows/merge-on-green.yml` listens for that name) and `on:` containing
   `pull_request`, `push` to `main` and `workflow_dispatch:` (merge-on-green starts CI on `main`
   after its merge, because a GITHUB_TOKEN merge starts no push run). Keep CI fast: cache
   dependencies (e.g. `cache: npm` in `actions/setup-node`) and run only what the local suite
   cannot. If it deploys on a push to `main`, follow the deploy note at the top of
   `merge-on-green.yml`. Record each chosen guide as one unticked line in `docs/PLAN.md` Phase 0
   (`- [ ] Write the <name> guide (<covers>) → docs/guides/<file>.md`, files `design.md`,
   `style.md`, `voice.md`, `competitors.md`, `monetization.md`, `tech-stack.md`) in place of the
   template's guides placeholder line; none chosen → delete that line and the gate's guides sentence. Write no guide now: they
   are written later, before Phase 1 code.
4. `git init -b main`; check `git var GIT_AUTHOR_IDENT` is the pseudonymous identity (real name or
   work email → stop and ask). Branch `docs/project-skeleton`, one commit.
5. Creating the GitHub repo is outward-facing: confirm, then
   `gh repo create <name> --private --source . --push`. Never public unless the owner says so.
   Then `gh label create merge-on-green --color 0e8a16` (used by the merge-on-green workflow).
6. `change_directory` to the folder, then the first plan (global CLAUDE.md → *Orchestration*);
   wait for approval before any agent starts.

## Update (`/np update`)

Brings **this** project's template-derived files up to the current version M, never overwriting
the owner's content. Never touch `~/.claude` itself.

1. **L1 or no project** → nothing to update, say so, stop. A `CLAUDE.md` without a Level line →
   ask the owner for the level (as in *Current level*). Read `UPGRADES.md` (see *Template
   version*) and `Templates: N` (missing = 0). N = M → "up to date", stop.
2. List the steps above N that apply to this level, with each step's risk category. Show them and
   ask in one `AskUserQuestion`: all, or pick which.
3. Per chosen step, follow its *Do*; first check *Already present if* and skip (say so) when it
   holds. Create missing files from `~/.claude/templates/…`, insert missing sections, and where a
   target file exists but differs, show the diff and ask. Never overwrite. Steps that are
   outward-facing (GitHub label, repo settings) are confirmed first.
4. Set `Templates: <stamp reached>` under the `Level:` line (add the line if missing) and add a
   Decision Log row: date, N → stamp, steps applied and skipped. The stamp is the highest step
   reached contiguously from N with no gap, where each step counts as handled if applied, already
   present, or not for this level (an L2 project therefore reaches M). A step the owner left
   unpicked stays open and stops the stamp before it; there is no "skip permanently". Say so.
5. **L2:** edit in place, no git. **L3:** branch `docs/template-update-<stamp reached>` off `main` (identity
   check as in *L3 Project*), one commit per step plus one for stamp and log, then open a PR
   whose risk category is the highest among the applied steps. High → wait for the owner's go
   (`/merge-pr` rules); Low/Medium follow the normal automatic-merge gates.
6. Report: steps applied / skipped (why), files changed, the PR.
