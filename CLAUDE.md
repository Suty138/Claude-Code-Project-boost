# CLAUDE.md — Claude-Code-Project-boost

Level: 2 (PoC) · since 2026-11-18 · Status: active

Loaded at the start of every session. General rules: `~/.claude/CLAUDE.md` (see *Project levels*:
level 2 rules apply) and the projects-root `CLAUDE.md`. This file wins where they disagree.
Promote with `/npp`; park with `/npa`. Levels never go down.

Plan and the question this PoC must answer: `docs/PLAN.md`. Decisions: `docs/decisions/Decision-Log.md`.

## What this is

Tool — a level-based project workflow for Claude Code (`/np`, `/npp`, `/npa`, L2/L3 templates,
L3 agents, PR risk categories), packaged with an installer so other Claude Code users can use it.

## How to run it

```bash
node hooks/bash-guard.test.js              # hook tests
./install.sh "<projects root>"             # install into ~/.claude (never overwrites; --force to)
HOME="$(mktemp -d)" ./install.sh "$(mktemp -d)/P"   # dry run into a throwaway home
```

## Rules for this PoC

- **This repo is meant to go public: nothing personal in any committed file.** No real names,
  emails, machine paths, project or client names, hosting providers, tokens. Machine paths are
  written as `{{PROJECTS_ROOT}}`. Scan the staged diff before every commit.
- Commits use the GitHub no-reply identity set in this repo's local config; check with
  `git var GIT_AUTHOR_IDENT` before committing.
- The repo holds the **published** versions. The owner's working copies live in `~/.claude`;
  copy changes across by hand, with paths replaced by the placeholder. Never run
  `install.sh --force` against the owner's own `~/.claude` without asking.
- Git exists here (unusual for L2), but no PRs or code review at this level: commit to `main`.
- Speed over polish: no test suite beyond the hook tests and the install dry run.
- Every decision taken goes in the Decision Log the same day; the plan's checkboxes stay current.
- English only.
