# CLAUDE.md — Claude-Code-Project-boost

Level: 3 (Project) · since 2026-11-30 · Status: active

Loaded at the start of every session. General rules come from `~/.claude/CLAUDE.md` (see
*Project levels* and *Orchestration*: level 3 rules apply) and the projects-root `CLAUDE.md`;
this file adds only what is specific to this project and wins where they disagree. Keep it under
~150 lines. Park with `/npa`. Levels never go down. Low/Medium PRs merge automatically once
all gates are green; High PRs (see *High-risk areas* below) always wait for the owner.

Scope, decisions and timeline: `docs/PLAN.md`. Which doc covers what: `docs/README.md`.

## What this is

Tool — a level-based project workflow for Claude Code (`/np`, `/npp`, `/npa`, `/handoff` and its alias `/cp`, L2/L3
templates, L3 agents, PR risk categories), packaged with an installer so other Claude Code users can use it.
For Claude Code users on Linux, macOS and Windows. **The repo is public**: anything committed is
published, which makes leaking personal data the highest risk.

## Stack

- bash installer (`install.sh`; Linux, macOS, Git Bash on Windows), Markdown skills, agents,
  templates and example CLAUDE.md files, optional Node.js hooks (shell guard, HANDOFF.md loader,
  break guard, idle checkpoint). No build, no hosting: users clone the public GitHub repo. A release is a tagged
  version.

## Commands

```bash
node hooks/bash-guard.test.js                       # hook tests; must be green before pushing
node hooks/session-state.test.js                    # loader and break guard tests; same rule
bash tests/install.test.sh                          # install tests against throwaway homes
bash tests/scan-personal-data.sh                    # personal-data scan: tracked files, commit metadata and messages
HOME="$(mktemp -d)" ./install.sh "$(mktemp -d)/P"   # manual install dry run into a throwaway home
./install.sh "<projects root>"                      # real install into ~/.claude (never overwrites; --force to)
```

A dry run must point at a throwaway projects root too: `install.sh` creates the root and writes a
`CLAUDE.md` into it.

`.personal-patterns` (git-ignored, optional): the owner's own regexes, one extended regex per line,
`#` comments allowed. The scan also checks them against files, commit metadata and messages, and
never prints the pattern text. CI runs only the generic patterns (emails, home paths, tokens),
because the file is not in the repo.

## Layout

```
skills/        /np /npp /npa /handoff (/cp alias), merge-pr, prove-bug, release
agents/        implementer, code-reviewer, regression-tester, docs-updater, merger
templates/     L2/ and L3/ files the skills create; UPGRADES.md (numbered steps for /np update)
claude-md/     global.CLAUDE.md -> ~/.claude/CLAUDE.md; projects-root.CLAUDE.md -> <projects root>/CLAUDE.md
hooks/         bash-guard.js, session-state.js (loader, break guard, idle checkpoint, /handoff path) + their tests
install.sh     fills {{PROJECTS_ROOT}}, copies into ~/.claude
docs/          this project's own docs (not installed)
```

## Domain rules Claude can't guess

- **Nothing personal in any committed file:** no real names, emails, machine paths, project or
  client names, hosting providers, tokens. Machine paths are written as `{{PROJECTS_ROOT}}`.
  Scan the staged diff before every commit.
- Every PR that changes `templates/` (or the files `/np` and `/npp` write into projects) adds a
  step to `templates/UPGRADES.md` in the same PR, so `/np update` can bring older projects along.
- Commits use the GitHub no-reply identity set in this repo's local config; check with
  `git var GIT_AUTHOR_IDENT` before committing.
- The repo holds the **published** versions. The owner's working copies live in `~/.claude`;
  copy changes across by hand, with paths replaced by the placeholder. Never run
  `install.sh --force` against the owner's own `~/.claude` without asking.
- Commands in the docs work on Linux, macOS and Windows: where they differ, give all three.
  The installer stays bash (Git Bash on Windows); it must also run on macOS's bash 3.2.
- Every decision taken goes in the Decision Log the same day; the plan's checkboxes stay current.
- English only.
- `skills/handoff/SKILL.md` is the source copy, also meant to be copied unchanged into other
  assistants: change it only here, and keep it working without hooks.

## High-risk areas (deep review + owner sign-off)

- Personal data in public content: a change that adds names, emails, paths, examples taken from
  real projects, or touches the git identity or signing config. A leak cannot be undone once
  published. (The diff scan for personal data runs on every PR, whatever its category.)
- Safety rules in `claude-md/global.CLAUDE.md`: *Safety*, *Git and pull requests*, *PR risk
  category* (incl. the auto-merge gates), *Clean up what you start*.

## Testing & verification

- Automated: the hook tests, the install tests and the personal-data scan. The CI workflow
  (`.github/workflows/ci.yml`) runs all three on Linux, macOS and Windows; on macOS the two bash
  scripts run with `/bin/bash` (3.2). CI first ran green on all three on 2026-12-09 (PR #3).
  A macOS job cancelled because no runner picked it up ("not acquired by Runner") is GitHub
  capacity, not a test failure: re-run the failed job.
- `main` is protected by a GitHub ruleset (D22): changes only by PR, the CI job must be green on
  all three OSes, no force-push or deletion, no bypass for anyone. Renaming the CI job or changing
  its OS matrix changes the check names: update the ruleset with it, or every PR is blocked.
- By hand: a skill change is tried in a real Claude Code session; an installer change on at least
  one other OS (Linux, Windows and macOS have been tested).

## Deployment

- None. A release is a tag on `main` (`vX.Y`), made with `/release` after the owner's go.
  A ruleset blocks moving or deleting `v*` tags: a bad release gets a new version.

## Notes for Claude

- When this file, `docs/PLAN.md` and the code disagree, say so and ask which is right.
- If Claude gets something wrong twice, add a line here. Prune stale lines.
