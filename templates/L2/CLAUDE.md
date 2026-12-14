# CLAUDE.md — {{PROJECT_NAME}}

Level: 2 (PoC) · since {{YYYY-MM-DD}} · Status: active
Templates: {{N}}

Loaded at the start of every session. General rules: `~/.claude/CLAUDE.md` (see *Project levels*:
level 2 rules apply) and `{{PROJECTS_ROOT}}/CLAUDE.md`. This file wins where they disagree.
Promote with `/npp`; park with `/npa`. Levels never go down.

Plan and the question this PoC must answer: `docs/PLAN.md`. Decisions: `docs/decisions/Decision-Log.md`.

## What this is

{{Type: app / website / tool / document / other}} — {{one or two sentences: what, for whom}}

## How to run it

```bash
{{preview or run command, port}}
```

## Rules for this PoC

- No git: there is no undo beyond the session's own rewind. The owner accepts this risk.
- Speed over polish: no code review, no test suite unless the PoC question needs one.
- Every decision taken goes in the Decision Log the same day; the plan's checkboxes stay current.
- {{languages for user-facing content}}
