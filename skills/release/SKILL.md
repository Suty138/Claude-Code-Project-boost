---
name: release
description: Run a versioned release end to end - merge pending PRs, test, migrate, deploy, tag, smoke test, changelog - stopping only for the owner's explicit go before production is touched. Use when the user says "release", "ship vX.Y", or "go live".
argument-hint: "[version, e.g. v1.4]"
---

# /release

Drive a release from merged work to a tagged, verified production deploy. Works in any
repository. **Read the project's own release process first**: a runbook, `docs/`, CLAUDE.md,
a `RELEASE.md`, CI workflows. Where it exists, follow it step by step and treat the steps
below as a checklist to compare against, not a replacement. Where none exists, say so and
propose the steps before running any of them.

## 0. Plan (no side effects)

- Version from `$ARGUMENTS`; if missing, propose one from the tags and commits since the last
  release (`git describe --tags --abbrev=0`, `git log <tag>..HEAD --oneline`) and ask.
- List what goes in: merged PRs / commits since the last tag, migrations, new or changed
  functions/services, config or secret changes, docs and changelog entries.
- State which environments exist (test/staging/production), what each runs now, and how each
  is deployed. Verify, don't assume: check the served version in a real browser or the
  deploy platform, not only `curl` (bot protection can answer scripted requests with a 200).
- Show the plan as a numbered list with the **production step marked**. Wait for approval.

## 1. Prepare

- Pending PRs: merge them with `/merge-pr`, in the order the plan gives.
- Clean tree, up to date with the remote, base branch as the project defines it.
- Back up first when the project has data at stake (database dump/snapshot before
  migrations). Record where the backup is.

## 2. Non-production first

- Apply migrations to the test environment, then **verify them by running as the role the app
  uses**, not by reading the SQL. Deploy functions/services to test. Run the full suite and
  the smoke tests against test.
- Anything that fails: stop, report, fix, re-run. Never carry a known failure forward.

## 3. Gate: the owner's go

Present a production-readiness summary:

- exact commands/SQL/migrations that will run against production, in order
- what was verified on test, and what was not
- rollback path (previous tag/branch, backup location, how to revert each step)
- steps that need the owner's hands (passwords, a mailbox, a card, a hosting panel)

Then **stop and wait for an explicit "go"**. Approval of the plan in step 0 is not the go.
No production change before it, and a go covers this release only.

## 4. Production

After the go, run the steps in the plan's order, reporting each. Pause where the owner's
hands are needed. Never put secrets in commands, logs or chat; never copy secrets or account
data between environments.

- Apply production migrations, deploy, then tag (`git tag -a vX.Y`), never move or delete an
  existing tag. Push the tag.
- Create the release notes / GitHub release if the project does so.
- Smoke-test production in a real browser: sign-in, the main flow, the thing this release
  changed. Report each check pass/fail. On a failure: halt and present the rollback.

## 5. Close out

- Update the runbook with anything that deviated, the changelog, status docs, and any
  "what runs where" table. Keep docs describing the current state.
- Final report: version, tag, commits shipped, migrations applied (per environment),
  smoke-test results, anything left open, and the rollback reference.

## Never

- Never touch production before the go in step 3.
- Never skip the non-production pass because a change "looks small".
- Never continue past a failed check without telling the owner.
- Never use destructive git operations (`reset --hard`, force-push, tag moves).
