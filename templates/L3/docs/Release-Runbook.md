# Release runbook — {{PROJECT_NAME}}

> Optional: only for projects that deploy. Run by `/release`, which stops for the owner's
> explicit **go** before production is touched. Long runs checkpoint to `PROGRESS.md`.

Environments: test/staging = {{host / branch}} · production = {{host / branch}}

## Phase 1 — gather the release on `main`

- [ ] Merge the approved PRs (`/merge-pr`), local tests green, CI green.
- [ ] Changelog: move "Unreleased" rows under the new version heading.

## Phase 2 — staging

- [ ] Deploy: {{command / who pulls}}
- [ ] Smoke test in a real browser: {{key pages, forms, consent → tracker request fires}}

## Phase 3 — release PR, then stop

- [ ] Open the release PR; report what goes out. **Wait for the owner's go.**

## Phase 4 — production, after the go

- [ ] {{migrations, then deploy, in that order}}
- [ ] Tag `vX.Y` (never move or delete a tag).
- [ ] Repeat the smoke test on production.

## Rollback

{{How to return to the previous tag; what cannot be rolled back (migrations, sent mail).}}

## Release report

Version, what shipped, checks run with results, anything skipped and why.
