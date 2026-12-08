# Decision log — Claude-Skill-New-Project

Standing decisions and why, newest first. A reversed decision keeps its row, marked
**Reversed YYYY-MM-DD → D#**. Promotions and parking are recorded here too.

| # | Date | Decision | Why | Alternatives considered |
|---|---|---|---|---|
| D7 | 2026-12-08 | L3 repos get a *Merge on green* Actions workflow: a session that may merge adds the `merge-on-green` label when CI is pending; the workflow merges once every check passes; a new push removes the label | Removes the last manual click from D6 on GitHub Free private repos. The label is the merge decision, so it is only added where a merge is already allowed | GitHub Pro + native auto-merge (cost); keep the one click (D6) |
| D6 | 2026-12-08 | Sessions never wait for CI: check once; pending → end the turn with one "Merge when green" button. Every PR is linked to its session (`bind_pr`). The local suite is the real gate. | The desktop app forbids polling CI and wakes a session only on CI failure, conflict or review comment, never on green; sessions stalled asking for a nudge. GitHub auto-merge is not possible on private repos with a Free plan (no branch protection), so the merge still needs one click. | `gh pr checks --watch` (banned polling); GitHub auto-merge (needs Pro or a public repo); an Actions workflow that merges on green (open) |
| D5 | 2026-11-18 | MIT license (provisional, O3) | Common for small tools others should reuse | Apache-2.0, none |
| D4 | 2026-11-18 | Commits use the GitHub no-reply address | The repo may go public; the author's real email must not appear in history | Real email |
| D3 | 2026-11-18 | Machine paths become `{{PROJECTS_ROOT}}`, filled by `install.sh` | Any user, any OS; no personal paths in the repo | Hard-coded example path; env variable |
| D2 | 2026-11-18 | The L2 project docs are committed to the repo, scrubbed of personal data | Owner's choice: the plan travels with the code | Local-only (git-ignored) docs |
| D1 | 2026-11-18 | Started at L2 (not promoted from L1): PoC question = does a clean install work for others | The workflow already existed in the author's setup; what's unproven is portability | Go straight to L3; make public first |
