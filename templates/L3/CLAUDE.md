# CLAUDE.md — {{PROJECT_NAME}}

Level: 3 (Project) · since {{YYYY-MM-DD}} · Status: active
Templates: {{N}}

Loaded at the start of every session. General rules come from `~/.claude/CLAUDE.md` (see
*Project levels* and *Orchestration*: level 3 rules apply) and `{{PROJECTS_ROOT}}/CLAUDE.md`;
this file adds only what is specific to this project and wins where they disagree. Keep it under
~150 lines. Park with `/npa`. Levels never go down. Low/Medium PRs merge automatically once
all gates are green; High PRs (see *High-risk areas* below) always wait for the owner.

Scope, decisions and timeline: `docs/PLAN.md`. Which doc covers what: `docs/README.md`.

## What this is

{{ONE_OR_TWO_SENTENCES: what it is, who it is for, the hard deadline if any, the highest-risk area}}

## Stack

- {{language / framework / database / hosting}}

## Commands

```bash
{{install}}     # e.g. npm ci (run first in every new worktree)
{{dev}}         # local preview, port {{PORT}}
{{test}}        # must be green before pushing
{{build}}       # must pass before declaring a change done
```

## Layout

```
{{key folders, one line each}}
```

## Domain rules Claude can't guess

- {{e.g. "never hard-code content in components", "words on screen differ from words in code", GDPR/CSP rules, languages}}

## High-risk areas (deep review + owner sign-off)

- {{paths that touch auth, payments, migrations, DNS/mail, personal data, e.g. `supabase/migrations/`, `api/checkout.*`}}

## Testing & verification

- {{what CI covers and what it does not; what must be checked by hand or in the browser}}

## Deployment

- {{environments, which branch deploys where, who presses the button; "none" if it doesn't deploy}}

## Notes for Claude

- When this file, `docs/PLAN.md` and the code disagree, say so and ask which is right.
- If Claude gets something wrong twice, add a line here. Prune stale lines.
