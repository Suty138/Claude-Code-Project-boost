# Template upgrades

Read by `/np update`. Each step brings the template-derived files of an existing project up to
what newer `/np` and `/npp` would create. The **highest step number is the current template
version**; a project records the version it has reached in its `CLAUDE.md` (`Templates: N`, directly
under the `Level:` line; no line means 0).

Rules for every step:

- Apply a step only to the levels it names, and only if its *Already present if* check does not
  hold (then skip it and say so).
- The stamp a project ends with is the highest step reached contiguously from its old number with
  no gap. A step counts as handled if applied, already present, or not for the project's level
  (so an L2 project reaches the current version). A step left unpicked stops the stamp before it;
  there is no "skip permanently".
- Never overwrite the owner's content: create missing files, insert missing sections, and show a
  diff and ask where a file exists but differs.
- New steps go at the end, numbered in sequence, in the same PR that changes `templates/` or the
  files `/np` and `/npp` write into projects.

Changes to the global rules (`claude-md/global.CLAUDE.md`) need no step: they apply once the owner
updates `~/.claude`.

## Step 1 — Merge-on-green workflow (2026-12-08)

- **Levels:** L3 · **Risk of the change in the project:** High (CI config)
- **What changed:** L3 repos get a workflow that merges a pull request labelled `merge-on-green`
  once every check has passed, so sessions never wait for CI.
- **Do:**
  1. Copy `~/.claude/templates/L3/.github/workflows/merge-on-green.yml` to
     `.github/workflows/merge-on-green.yml`.
  2. Make sure a CI workflow named `CI` exists (the template's `workflows:` list names it). Missing
     → add one that runs the project's test command (stub if no code yet), with `name: CI`; a
     differently named CI workflow → add its name to `workflows:` in the merge-on-green file.
  3. If the project deploys on a push to `main`, follow the deploy note at the top of the workflow
     (the deploy workflow must also run on `workflow_run` of "Merge on green").
  4. Create the label: `gh label create merge-on-green --color 0e8a16`. This is outward-facing:
     confirm with the owner first.
- **Already present if:** `.github/workflows/merge-on-green.yml` exists and the label exists
  (`gh label list`).

## Step 2 — Guides question (2026-12-14)

- **Levels:** L3 · **Risk of the change in the project:** Low (docs)
- **What changed:** L3 setup asks which guides the project needs; the choice is recorded in the
  plan and the guides are written before Phase 1 code.
- **Do:** ask "Which guides will this project need?" exactly as `/np` does (two `multiSelect`
  questions: Product: Design, Style, Voice; Business & tech: Competitor analysis, Monetization,
  Tech stack; none is fine). In `docs/PLAN.md` Phase 0 add one unticked line per chosen guide,
  `- [ ] Write the <name> guide (<covers>) → docs/guides/<file>.md` (files `design.md`, `style.md`,
  `voice.md`, `competitors.md`, `monetization.md`, `tech-stack.md`), and add to the Phase 0 gate
  the sentence "the guides chosen at setup are written before Phase 1 code starts". None chosen →
  add nothing.
- **Already present if:** `docs/PLAN.md` Phase 0 mentions `docs/guides/`, or the Decision Log
  records that the owner already answered the guides question.

## Step 3 — CI on main after merge-on-green (2026-12-21)

- **Levels:** L3 · **Risk of the change in the project:** High (CI config; the project's PR waits for the owner's go)
- **What changed:** a merge made with GITHUB_TOKEN starts no push run, so `main` was never tested
  after a merge-on-green merge; the workflow now starts the CI workflow on `main` itself.
- **Do:**
  1. Update `.github/workflows/merge-on-green.yml` from
     `~/.claude/templates/L3/.github/workflows/merge-on-green.yml`. If the project's file differs
     from the step 1 template in more than this change, show the diff and ask first. If the
     project's main CI workflow is not named `CI`, set `CI_WORKFLOW` to its name.
  2. Add `workflow_dispatch:` to the `on:` of the workflow named by `CI_WORKFLOW` (only that one
     is started).
- **Already present if:** the project's merge-on-green file contains `gh workflow run` and the
  workflow named by `CI_WORKFLOW` has `workflow_dispatch`.

## Step 4 — Keep STATE.md out of git (2026-12-21)

- **Levels:** L3 · **Risk of the change in the project:** Low (no-runtime config)
- **What changed:** `/cp` saves checkpoints to `STATE.md`. One saved before `git init` is not yet
  ignored and would be committed.
- **Do:** if `git ls-files -- ":(icase)STATE.md"` lists a file, stop and ask the owner. Otherwise
  add the line `/STATE.md` to `.gitignore` (create the file if missing).
- **Already present if:** `.gitignore` has the line `/STATE.md`.

## Step 5 — Keep HANDOFF.md out of git (2026-12-26)

- **Levels:** L3 · **Risk of the change in the project:** Low (no-runtime config)
- **What changed:** `/handoff` (alias `/cp`) saves the private checkpoint to `HANDOFF.md` instead of
  `STATE.md`.
- **Do:** if `git ls-files -- ":(icase)HANDOFF.md"` lists a file, or a `HANDOFF.md` exists whose
  first line is not the marker `<!-- cp:state -->` (tracked or not), it is the project's own shared
  handoff: change nothing, tell the owner, and count the step as handled. Otherwise add the line
  `/HANDOFF.md` to `.gitignore` (create the file if missing) and keep `/STATE.md`.
- **Already present if:** `.gitignore` has the line `/HANDOFF.md`.
