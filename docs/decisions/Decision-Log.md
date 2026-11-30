# Decision log — Claude-Code-Project-boost

Standing decisions and why, newest first. A reversed decision keeps its row, marked
**Reversed YYYY-MM-DD → D#**. Promotions and parking are recorded here too.

| # | Date | Decision | Why | Alternatives considered |
|---|---|---|---|---|
| D12 | 2026-11-30 | **Promoted L2 → L3.** Gate: PoC answered yes (clean installs on Windows and Linux, end-to-end run on Linux, history scan clean; macOS untested → CI job); stack bash + Markdown + Node hook, no hosting, releases are tags; PoC code is the base; high-risk areas: public content/personal data and the safety rules in global.CLAUDE.md; keep the existing public repo (exception to L3's private repo); no budget or deadline. Carried over: all code, every CLAUDE.md rule, open decisions O1/O3, the macOS test. Left behind: the L2 plan, snapshot in `docs/reviews/2026-11-30-poc-plan.md` | The PoC question is answered; from now on changes go by PR with review | Stay at L2; a new private dev repo next to the public one |
| D11 | 2026-11-30 | Docs and installer are OS-neutral: install steps for Linux/macOS and Windows (Git Bash); commands given for all three OSes where they differ; `~` accepted as projects root | Users run Claude Code on Linux and macOS too, not only Windows | Windows-only docs; a separate PowerShell installer (out of scope) |
| D10 | 2026-11-30 | The repo goes public (closes O2); the owner switches the visibility | Others should be able to use it; the history scan found no personal data | Stay private; public only after L3 |
| D9 | 2026-11-30 | Repo renamed to Claude-Code-Project-boost (owner, on GitHub); remote and docs updated | Owner's choice of name | Keep Claude-Skill-New-Project |
| D8 | 2026-11-25 | Cleanup rule at every level: whoever starts a process stops it before reporting; long-running processes only via `run_in_background` / `preview_start`; reports end with a Cleanup line the main session checks; never kill what you didn't start | Testing showed subagents leaving ports occupied and programs open | A SubagentStop hook that enforces it (possible later step); killing by process name (would hit the owner's own servers) |
| D7 | 2026-11-20 | Ad-hoc helpers apply at every level (L1–L3), not only L3; subagent limit raised from 3 to 5 (helpers and L3 agents together). Extends D6 | Context and token savings matter at every level; 3 was too tight once helpers count | Helpers L3 only; separate limits for helpers and agents |
| D6 | 2026-11-20 | L3: Opus may spawn read-only ad-hoc helper subagents on its own (Haiku for lookups, Sonnet for judgment), answer-only briefs, key facts spot-checked, counted in the 3-agent cap | Keep Opus's context small and save tokens; the fixed agent roster was too rigid | Only the named agents; ask the owner per helper |
| D5 | 2026-11-18 | MIT license (provisional, O3) | Common for small tools others should reuse | Apache-2.0, none |
| D4 | 2026-11-18 | Commits use the GitHub no-reply address | The repo may go public; the author's real email must not appear in history | Real email |
| D3 | 2026-11-18 | Machine paths become `{{PROJECTS_ROOT}}`, filled by `install.sh` | Any user, any OS; no personal paths in the repo | Hard-coded example path; env variable |
| D2 | 2026-11-18 | The L2 project docs are committed to the repo, scrubbed of personal data | Owner's choice: the plan travels with the code | Local-only (git-ignored) docs |
| D1 | 2026-11-18 | Started at L2 (not promoted from L1): PoC question = does a clean install work for others | The workflow already existed in the author's setup; what's unproven is portability | Go straight to L3; make public first |
