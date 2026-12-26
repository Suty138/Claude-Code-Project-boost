# Claude-Code-Project-boost — Plan

Level 3 (Project) · Status: active · Last updated: 2026-12-26

History before level 3 (brainstorm, PoC question and findings) stays in the Decision Log's
promotion rows; the PoC plan is kept as `docs/reviews/2026-11-30-poc-plan.md`.

## 1. Goal

Claude Code users on Linux, macOS and Windows can install the level-based project workflow from
the public repo with one command and use `/np`, `/npp` and `/npa` without editing anything but
their own environment section. The repo never contains the author's personal data.

## 2. Decisions & constraints

| # | Decision / constraint | Reason |
|---|---|---|
| D1 | The PoC code is the base of L3; nothing thrown away | The PoC answered its question: clean installs on Windows and Linux, end-to-end run on Linux |
| D2 | The repo stays public (exception to L3's "private repo") | Others should use it; see Decision Log D10 |
| D3 | No hosting; a release is a tag on `main` | Users clone the repo |
| D4 | Installer stays bash; Windows uses Git Bash | One installer for all OSes; a PowerShell installer is out of scope |

Budget: none · Hard deadline: none · Out of scope: a PowerShell installer, a plugin/marketplace
package, automatic sync from the owner's `~/.claude`.

## 3. Target architecture

`install.sh` copies `skills/`, `agents/`, `templates/` and `hooks/` into `~/.claude`, filling in
`{{PROJECTS_ROOT}}`, and places the two example CLAUDE.md files without overwriting existing ones.
Everything else runs inside Claude Code.

## 4. Phases

Each phase ends with a gate; the next starts only when the gate is passed.

### Phase 0: Setup

- [x] Repository public on GitHub; local dev and test commands in `CLAUDE.md`
- [x] CI (GitHub Actions) on Linux, macOS and Windows: hook tests + install dry run + a check that
      no `{{PROJECTS_ROOT}}` is left and no personal data pattern is in the tree — size M, **High**
      (CI config). Also closes the open macOS install test. First green on all three: 2026-12-09
      (PR #3; macOS needed a re-run because no runner picked up the first attempt).
- [x] Owner: protect `main` on GitHub (PRs only, CI required) — done 2026-12-21 (D22)
- [x] Riskiest assumption: the installer runs on macOS's bash 3.2 — answered yes: the install test
      and personal-data scan passed under `/bin/bash` 3.2 on the macOS CI job (2026-12-09)

Gate: CI green on all three OSes; `main` protected. Passed 2026-12-21.

### Phase 1: First release

- [x] `/np` and `/npp` ask which of six guides an L3 project needs and record them in Phase 0 of
      its plan (D17) — size S, Medium
- [x] `/np update` and per-project template versions (`Templates: N`, `templates/UPGRADES.md`)
      (D18) — size M, Medium
- [x] `/merge-pr` runs the update, tests and merge in a background subagent (D19) — size S, High
- [x] merge-on-green starts CI on `main` after merging; template step 3 (D20) — size S, High
- [x] `/cp` checkpoints, STATE.md loader and break guard hooks; template step 4 (D21) — size M,
      High
- [x] Decide O1: skills read templates and lists when a step needs them, and load-time commands
      stay inside the current folder (D23) — size S, Medium
- [x] Optional idle checkpoint: run `/cp` in a big idle session while the cache is warm (D26) —
      size M, High. Tried live 2026-12-22 with a 2-minute wait: the real `/cp` ran with a dev server
      up, and `/clear` reported the old session's ID. Not tried live: `/clear` during a countdown
      (cancelling was tested with the script alone), in-app `/resume`
- [x] The loader names checkpoints from other worktrees when this folder has none (D24) — size S,
      High
- [x] Decide O3: the license stays MIT (D25) — size S, Low
- [ ] `docs/guides/`: a short user guide for the commands, if the README gets too long — size S
- [x] Tag `v1.0` with `/release` after the owner's go (2026-12-23)

Gate: `v1.0` tagged; README install steps work as written on all three OSes.

### Phase 2: Portable handoff

- [x] One `/handoff` skill for private and shared use, `/cp` as its alias, `HANDOFF.md` replacing
      `STATE.md`; template step 5 (D27) — size M, High
- [ ] Use `/handoff` for real in a second assistant — size S
- [ ] Release it with `/release` after the owner's go — size S

Gate: tried in a second assistant; release tagged.

## 5. Scope priorities (MoSCoW)

- **Must:** installer works on Linux, macOS, Windows; no personal data; README accurate
- **Should:** CI on all three OSes; tagged releases
- **Could:** a user guide in `docs/guides/`; an uninstall option
- **Won't (now):** PowerShell installer, plugin/marketplace package, auto-sync from `~/.claude`

## 6. Open decisions

None open. Settled ones are in the Decision Log.

## 7. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Personal data reaches the public repo | Medium | High, cannot be undone | High-risk area; diff scan before every commit; CI pattern check |
| Installer breaks on macOS bash 3.2 | Medium | Medium | macOS CI job |
| The owner's `~/.claude` and the repo drift apart | High | Low | Copy changes across in the same session; compare before a release |
| A user's existing setup is overwritten | Low | High | Installer never overwrites without `--force`, never a CLAUDE.md |

## 8. Definition of done (every item)

- Merged by PR with the hook tests and install dry run green; CI green once it exists.
- No personal data in the diff or commit metadata.
- Commands documented for all three OSes where they differ.
- Docs and this plan updated in the same PR.
