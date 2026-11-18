# Decision log — Claude-Skill-New-Project

Standing decisions and why, newest first. A reversed decision keeps its row, marked
**Reversed YYYY-MM-DD → D#**. Promotions and parking are recorded here too.

| # | Date | Decision | Why | Alternatives considered |
|---|---|---|---|---|
| D5 | 2026-11-18 | MIT license (provisional, O3) | Common for small tools others should reuse | Apache-2.0, none |
| D4 | 2026-11-18 | Commits use the GitHub no-reply address | The repo may go public; the author's real email must not appear in history | Real email |
| D3 | 2026-11-18 | Machine paths become `{{PROJECTS_ROOT}}`, filled by `install.sh` | Any user, any OS; no personal paths in the repo | Hard-coded example path; env variable |
| D2 | 2026-11-18 | The L2 project docs are committed to the repo, scrubbed of personal data | Owner's choice: the plan travels with the code | Local-only (git-ignored) docs |
| D1 | 2026-11-18 | Started at L2 (not promoted from L1): PoC question = does a clean install work for others | The workflow already existed in the author's setup; what's unproven is portability | Go straight to L3; make public first |
