# Projects root — rules for every project in this folder

Loaded for every project under `{{PROJECTS_ROOT}}/` (Claude Code reads CLAUDE.md files in
parent folders). The global rules are in `~/.claude/CLAUDE.md`; each project's own `CLAUDE.md`
adds its stack, commands and domain rules and wins where they disagree.

Note: a worktree created **outside** this folder does not load this file. Anything that must hold
everywhere belongs in the global file instead.

## Project layout by level

Projects here are level 2 (PoC) or level 3 (Project); level 1 brainstorms never get a folder here
(see `~/.claude/CLAUDE.md` → *Project levels*). `/np` creates the files from
`~/.claude/templates/L2/` or `L3/`, and `/npp` adds what the next level needs.
`_ideas\` holds brainstorms archived with `/npa` (one folder each, with `IDEA.md`); it is not a
project, and `/np` offers them when starting an L2.

| File | L2 | L3 | Holds | Rule |
|---|---|---|---|---|
| `CLAUDE.md` | ✔ | ✔ | Level line, what this is, commands, domain rules Claude can't guess | Under ~150 lines. A rule goes here only if breaking it is easy and costly. |
| `docs/PLAN.md` | ✔ (PoC question, findings) | ✔ (phases, risks) | Goal, decisions, steps, open decisions | Tick boxes and adjust with the work. |
| `docs/decisions/Decision-Log.md` | ✔ | ✔ | Standing decisions, promotions, parking | Add a row when a decision is taken or reversed. |
| `docs/README.md` | | ✔ | Which doc covers what | Update when a doc is added or removed. |
| `docs/decisions/Changelog.md` | | ✔ | What changed when, newest first | One dated row per change. |
| `docs/reviews/YYYY-MM-DD-<topic>.md` | | ✔ | Dated assessments, the PoC plan snapshot | **Never edited** after writing; a newer review goes beside it. |
| `docs/guides/` | | ✔ | The current state only | No history, no "used to". |
| `docs/Release-Runbook.md` | | if it deploys | Release steps, rollback | — |

When a project already has its own layout (e.g. `docs/work-plan.md`, `docs/adr/`), keep it and
say which file plays which role in `docs/README.md` rather than renaming.

## Environment (this machine)

<!-- Fill in once, so Claude stops rediscovering it. Delete lines that don't apply. -->
- OS and shells: {{e.g. Ubuntu 24.04, bash / macOS, zsh / Windows 11, Git Bash + PowerShell}}
- Installed: {{runtimes and CLIs, with paths if they are not on the PATH}}
- Not installed: {{things Claude should not try to use, e.g. Docker}}
- If the folder is synced (NAS, cloud drive): a file may be briefly locked right after a large
  write — wait and retry rather than force.
- Paths may contain spaces: always quote them.

## Content conventions

<!-- Example conventions; adapt to your audience. -->
- Bilingual sites: every page and content entry exists in every language, and the language
  switch lands on the equivalent page.
- GDPR by default: no third-party request before consent, no tracking without consent, secrets
  outside the web root.
- Legal texts (Impressum, Datenschutz, contracts) are drafts for the owner to confirm; never
  present them as final legal advice.
