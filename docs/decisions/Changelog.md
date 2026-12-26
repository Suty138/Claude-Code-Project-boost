# Changelog — Claude-Code-Project-boost

One dated row per change, newest first. Releases get a heading with their tag.

## Unreleased

| Date | Change | PR |
|---|---|---|
| 2026-12-26 | New portable `/handoff` skill for private and shared use, `/cp` is now its alias; `HANDOFF.md` replaces `STATE.md`, older ones are still loaded and renamed (`hooks/session-state.js`, global rules, `/np`, `/npp`, template step 5; D27) | — |
| 2026-12-23 | `implementer` commits after each working piece and never edits files with a script; `code-reviewer` checks layout changes on the rendered page at 375 px and 1280 px | — |

## v1.0 (2026-12-23)

First release.

| Date | Change | PR |
|---|---|---|
| 2026-12-22 | Optional idle checkpoint: `Stop` and `SessionEnd` hooks wake a big idle session once after 50 minutes to run `/cp` (`hooks/session-state.js`, installer snippet; D26) | — |
| 2026-12-22 | Checkpoint loader: if a folder has no usable `STATE.md`, it names up to 3 checkpoints from the repository's other worktrees (title, age, branch, path only; `hooks/session-state.js`, D24) | — |
| 2026-12-22 | `/np`, `/npp` and `/npa` read templates, upgrade steps and the idea and parked lists when a step needs them instead of inlining them at load time; load-time commands stay inside the current folder, checked for every skill by `tests/install.test.sh` (D23) | — |
| 2026-12-21 | GitHub: `main` and `v*` tags protected by rulesets, secret scanning with push protection and private vulnerability reporting on; Phase 0 gate passed, docs updated (D22) | — |
| 2026-12-21 | New `/cp` checkpoint skill (`STATE.md`); optional hooks load it and hold the first message once after a long break (`hooks/session-state.js`); global rules gain *Checkpoints* and *Side tasks*; L3 setup ignores `STATE.md`, upgrade step 4 for older projects (D21) | — |
| 2026-12-21 | `merge-on-green` starts CI on `main` after merging (`gh workflow run`, `actions: write`); CI workflows created by `/np` get `workflow_dispatch:`; template step 3 (D20) | — |
| 2026-12-15 | `/merge-pr` runs the update, tests and merge in the new background `merger` agent (modes `merge-go`, `merge-auto`, `prepare`; `--here` for the foreground); the go and judgment calls stay in the session (D19) | — |
| 2026-12-14 | `/np update` and `Templates: N` stamp in project `CLAUDE.md`; new `templates/UPGRADES.md` with backfilled steps 1 (merge-on-green) and 2 (guides question); `/np status` shows the template version (D18) | — |
| 2026-12-14 | `/np` (L3) and `/npp` (L2 → L3) ask which of six guides the project needs and record them as unticked Phase 0 items; L3 plan template gets the placeholder line and gate wording (D17) | — |
| 2026-12-09 | Docs: CI green on Linux, macOS and Windows for the first time; macOS bash 3.2 install confirmed; Phase 0 CI items ticked | — |
| 2026-12-09 | README: how to give an agent skills | — |
| 2026-12-09 | Read-only agents (code-reviewer, regression-tester) deny Claude Code's file-editing tools; install test guards it (D16) | — |
| 2026-12-08 | Sessions never wait for CI: check once, link every PR to its session, end with a button or the `merge-on-green` label (D14). New L3 template `.github/workflows/merge-on-green.yml` merges a labelled PR into `main` once every check passes (D15) | #3 |
| 2026-11-30 | CI workflow (Linux, macOS, Windows): hook tests, install test, personal-data scan; optional git-ignored `.personal-patterns` for local scans | — |
| 2026-11-30 | Promoted to L3: L3 docs added, CLAUDE.md and plan rewritten for L3 | — |
| 2026-11-30 | Repo made public | — |
| 2026-11-30 | Docs and installer OS-neutral (Linux, macOS, Windows); `~` accepted as projects root | — |
| 2026-11-30 | Repo renamed to Claude-Code-Project-boost | — |
| 2026-11-25 | Cleanup rule: whoever starts a process stops it before reporting | — |
| 2026-11-20 | Ad-hoc helper subagents at every level; limit of 5 subagents | — |
| 2026-11-18 | First version: skills, agents, templates, installer, hook, README | — |
