# {{PROJECT_NAME}} — Plan

Level 3 (Project) · Status: {{active / live / parked}} · Last updated: {{YYYY-MM-DD}}

History before level 3 (brainstorm, PoC question and findings) stays in the Decision Log's
promotion rows; the PoC plan is kept as `docs/reviews/YYYY-MM-DD-poc-plan.md`.

## 1. Goal

{{What success looks like, for whom, by when. 2–4 sentences.}}

## 2. Decisions & constraints

| # | Decision / constraint | Reason |
|---|---|---|
| D1 | {{e.g. static site, no CMS}} | {{why}} |

Budget: {{€}} · Hard deadline: {{date or none}} · Out of scope: {{list}}

## 3. Target architecture

{{Short description; Mermaid diagram if more than ~3 moving parts.}}

## 4. Phases

Each phase ends with a gate; the next starts only when the gate is passed.

### Phase 0: Setup

- [ ] Repository, branch rules, CI
- [ ] Local dev and test commands documented in `CLAUDE.md`
- [ ] Riskiest technical assumption tested: {{spike}}
- [ ] {{Guides chosen at setup, one line each: "Write the <name> guide (<covers>) → docs/guides/<file>.md"; none chosen → delete this line and the gate's guides sentence}}

Gate: {{what must be true}}; the guides chosen at setup are written before Phase 1 code starts.

### Phase 1: {{name}}

- [ ] {{work item}} — size S/M/L

Gate: {{what must be true}}

## 5. Scope priorities (MoSCoW)

- **Must:** {{…}}
- **Should:** {{…}}
- **Could:** {{…}}
- **Won't (now):** {{…}}

## 6. Open decisions

| # | Question | Options | Owner | Due |
|---|---|---|---|---|

## 7. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|

## 8. Definition of done (every item)

- Code merged with tests; CI green; checked in the browser where visual.
- User-facing text exists in every project language.
- Privacy/security impact checked.
- Docs and this plan updated in the same PR.
