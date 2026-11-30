# Claude-Code-Project-boost — PoC plan

Level 2 (PoC) · Status: active · Last updated: 2026-11-30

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

Added since packaging (see the Decision Log): ad-hoc read-only helper subagents at every level,
limit of 5 subagents at once (D6, D7); the cleanup rule for processes agents start (D8); repo
renamed from Claude-Skill-New-Project (D9); docs and installer OS-neutral (D11).

## 3. Scope

- **In:** installer (bash: Linux, macOS, Git Bash on Windows), skills, agents, templates, example
  CLAUDE.md files, optional hook, README.
- **Out:** a PowerShell installer, a plugin/marketplace package, automatic sync from `~/.claude`.
- Budget: none · Deadline: none

## 4. Steps

- [x] Package the files with placeholders; personal-data scan; push to the private repo
- [x] Installer dry run into a throwaway `HOME`: no placeholders left, re-run skips existing files
- [x] Clean install from a fresh GitHub clone into an empty `HOME`, projects root with a space in
      its name (Windows, Git Bash) — 2026-11-18
- [x] Load-time `` !`command` `` lines run correctly against the installed files (bash) — 2026-11-18
- [x] Final personal-data scan of the whole repo, its history and commit metadata — 2026-11-30
- [x] Docs and installer OS-neutral: Linux/macOS/Windows install steps, `~` accepted as projects
      root, OS-specific commands given for all three — 2026-11-30
- [x] Clean install on Linux — owner, as part of the end-to-end run, 2026-11-30
- [ ] Clean install on macOS (no Mac available). Watch for: macOS ships bash 3.2.
- [x] End-to-end run in Claude Code on a fresh, signed-in account: `/np` L1 → `/npa` →
      `/npa resume` → L2 → `/npp` → L3 (repo creation on a test repo) — owner, on a Linux
      machine, 2026-11-30
- [x] Owner: make the repo public in the GitHub settings (D10) — 2026-11-30
- [ ] Decide: promote to L3 after the end-to-end run

## 5. Findings

| Date | Finding | Evidence |
|---|---|---|
| 2026-11-30 | Install and end-to-end run on a Linux machine work: the PoC question is answered yes | Owner's test |
| 2026-11-30 | Installer accepts `~/Projects`, a root with spaces, and a Windows path with backslashes; 25 files each, no placeholder left | Three runs into throwaway `HOME`s (Git Bash) |
| 2026-11-30 | No personal data in any file, any past version or any commit's author/committer; only `main` is on GitHub | `git grep` and `git log --all -p` scan for names, emails, machine paths, project names, providers, token patterns |
| 2026-11-25 | Subagents in the author's projects left ports occupied and programs open → cleanup rule (D8) | Owner's testing |
| 2026-11-18 | Installer works into an empty `HOME`; no `{{PROJECTS_ROOT}}` left; second run skips all existing files | Dry run in a temp folder |
| 2026-11-18 | Hook tests pass | `node hooks/bash-guard.test.js`: all 91 cases pass |
| 2026-11-18 | Clean install from a fresh clone: 25 files, exit 0; no `{{PROJECTS_ROOT}}` left; no personal data; no CRLF; all skill/agent frontmatter valid (name = folder/file); every `~/.claude/…` path the files mention exists; every referenced agent and slash command is installed or built in (`Explore`, `/code-review`); hook tests pass from the installed copy | Fresh `gh repo clone` + `install.sh` into an empty `HOME` |
| 2026-11-18 | Load-time commands work on a clean install: `/np` lists an archived idea, `/npa` finds a parked project and the idea, `/npp` reads the level line; template paths are filled in | Each skill's `` !`…` `` lines run with bash in test folders |
| 2026-11-18 | Multi-line `` !`cat …` `` template blocks may not be inlined at load time; Claude Code then turns them into "run these commands first" | Observed when `/npp` ran in the author's setup |

## 6. Open decisions

| # | Question | Options |
|---|---|---|
| O1 | Keep the templates inlined in `/np` and `/npp`, or let Claude read them? | Inline (fewer steps if it works) / read (simpler, one extra call) |
| O3 | License | MIT (current) / other |

Closed: O2 public or private → public (D10).
