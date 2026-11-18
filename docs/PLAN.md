# Claude-Skill-New-Project — PoC plan

Level 2 (PoC) · Status: active · Last updated: 2026-11-18

## 1. The question this PoC answers

Does a clean install from this repo work for someone else: `install.sh` on a fresh account, then
`/np`, `/npp` and `/npa` (incl. `resume`) end to end, without errors and without any of the
author's personal data?

Answered when: a fresh install (new OS user or empty `HOME`, no prior `~/.claude`) completes, and
one run through L1 → `/npa` → `/npa resume` → L2 → `/npp` → L3 succeeds in Claude Code, with no
step needing a file or path that only exists on the author's machine.

## 2. Where it came from

Started at L2. The workflow was designed and tested in the author's own Claude Code setup, then
packaged for GitHub: personal paths replaced by `{{PROJECTS_ROOT}}`, project-specific agent steps
made generic, an installer and README added. No brainstorm phase.

## 3. Scope

- **In:** installer, skills, agents, templates, example CLAUDE.md files, optional hook, README.
- **Out:** a PowerShell installer, a plugin/marketplace package, automatic sync from `~/.claude`.
- Budget: none · Deadline: none

## 4. Steps

- [x] Package the files with placeholders; personal-data scan; push to the private repo
- [x] Installer dry run into a throwaway `HOME`: no placeholders left, re-run skips existing files
- [ ] Clean-install test on a fresh account (Windows Git Bash; macOS/Linux if available)
- [ ] End-to-end run: `/np` L1 → `/npa` → `/npa resume` → L2 → `/npp` → L3 (repo creation on a test repo)
- [ ] Check the load-time `` !`command` `` context works after install (no `ls`/`cat` rediscovery steps)
- [ ] Final personal-data scan of the whole repo and its history
- [ ] Decide: promote to L3 and/or make the repo public

## 5. Findings

| Date | Finding | Evidence |
|---|---|---|
| 2026-11-18 | Installer works into an empty `HOME`; no `{{PROJECTS_ROOT}}` left; second run skips all existing files | Dry run in a temp folder |
| 2026-11-18 | Hook tests pass | `node hooks/bash-guard.test.js`: all 91 cases pass |
| 2026-11-18 | Multi-line `` !`cat …` `` template blocks may not be inlined at load time; Claude Code then turns them into "run these commands first" | Observed when `/npp` ran in the author's setup |

## 6. Open decisions

| # | Question | Options |
|---|---|---|
| O1 | Keep the templates inlined in `/np` and `/npp`, or let Claude read them? | Inline (fewer steps if it works) / read (simpler, one extra call) |
| O2 | Public or stay private after the PoC? | Public / private / public after L3 |
| O3 | License | MIT (current) / other |
