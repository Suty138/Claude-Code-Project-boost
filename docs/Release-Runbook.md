# Release runbook — Claude-Code-Project-boost

Run by `/release`, which stops for the owner's explicit **go** before anything is tagged. Nothing
is deployed: a release is a tag on `main` that users can check out.

## Phase 1 — gather the release on `main`

- [ ] Merge the approved PRs (`/merge-pr`); hook tests, install dry run and CI green.
- [ ] Personal-data scan of the whole tree and of every commit since the last tag (authors included).
- [ ] The owner's `~/.claude` and the repo agree (no change left uncopied either way).
- [ ] Changelog: move "Unreleased" rows under the new version heading.

## Phase 2 — check

- [ ] Fresh clone + `install.sh` into a throwaway `HOME` on at least one OS; README steps work as written.

## Phase 3 — stop

- [ ] Report what goes out. **Wait for the owner's go.**

## Phase 4 — tag, after the go

- [ ] Tag `vX.Y` on `main` and push the tag (never move or delete a tag).
- [ ] Optional: a GitHub release with the changelog section as its notes.

## Rollback

A bad release gets a fixed next version; tags are never moved. Users on the bad version update with
`git pull` and re-run `install.sh --force` for the files that changed.

## Release report

Version, what shipped, checks run with results, anything skipped and why.
