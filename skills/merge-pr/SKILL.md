---
name: merge-pr
description: Safely merge a pull request into its base branch. Use when the user says "merge it", "merge PR", or asks to land a branch. Handles conflicts, tests, stacked PRs and branch cleanup, and stops for the owner's go before the merge (except Low/Medium PRs in explicit Level 3 projects, which merge automatically once all gates are green).
argument-hint: "[PR number or branch; default: current branch's PR]"
---

# /merge-pr

Land a pull request safely. Works in any repository: read the project's CLAUDE.md (and any
docs it points to) first, and where it states a rule for merging, testing or branching, that
rule wins over the defaults below.

## 1. Identify

- Resolve the PR from `$ARGUMENTS`, else from the current branch (`gh pr view`).
- Report: PR number, title, head → base, state, mergeability, CI status, and whether the PR
  is a stacked one (its base is not the repository's main branch) or has others stacked on it
  (`gh pr list --base <head-branch>`).
- If the PR is already merged or closed, say so and stop.

## 2. Bring it up to date

- `git status` first. If there are uncommitted changes, stop and ask: never discard them.
- Fetch, then merge the base branch into the head branch (merge, not rebase, unless the
  project says otherwise, so published history is not rewritten).
- Resolve conflicts with the Edit tool. Never use `sed`, `awk` or shell heredocs on source,
  migrations, SQL or docs. For every conflicted file, read both sides and say in one line
  how you resolved it. Never resolve by taking one side wholesale without reading the other.
- Never run `git checkout -- <file>`, `git checkout .`, `git reset --hard` or `git stash` /
  `git stash pop` to get past a problem. Use a WIP commit or a tagged stash
  (`git stash push -u -m <unique-tag>`, restore with `git stash apply <sha>`).

## 3. Verify

- Find the test commands in CLAUDE.md, the README, `package.json`, a Makefile or CI config.
- Run everything that can run locally. If part of the suite needs a human or a browser
  (visible tab, staging), say which part and whether it has been done. Do not call that
  part green.
- A failing test: decide out loud whether the code or the test is wrong. Never loosen an
  assertion to go green.
- Check CI on the PR **once** (`gh pr checks`, no `--watch`). A green CI tick is not the whole
  suite if the project says otherwise.
- Make sure the PR is linked to this session: the app's `get_status`, then `bind_pr` if it does
  not show it, so a CI failure or conflict wakes the session.
- **CI pending: never wait in the session** (no `--watch`, sleep loops, scheduled wake-ups; the
  app forbids polling and nothing wakes the session on green). Finish everything else, then:
  - repo has `.github/workflows/merge-on-green.yml` and the merge is allowed (step 5) →
    `gh pr edit <n> --add-label merge-on-green` and end the turn; GitHub merges when every check
    passes. Report it as "queued to merge on green", not as merged.
  - otherwise → end the turn with one "Merge when green" button and check once more next turn.
- CI red: treat it like a failing local test. CI not reachable (permission error): say so with
  the message, merge only on the owner's explicit go.

## 4. Check what rides along

- Docs, changelog, decision log: does the project require an update with the change? If so,
  is it in the diff?
- Migrations or deploy steps in the diff: list them. Do not apply anything to a production
  environment as part of a merge unless the user has said so in this conversation.
- A stacked PR: retarget every PR stacked on this one to the main branch **before** merging
  this one with `--delete-branch`, or the stacked PR closes.

## 5. Gate

Show a short summary: what the PR does, test results, CI status, anything not verified,
anything that follows the merge (migrations, deploy, release). Then **wait for the user's
explicit go** unless they already said "merge it" for this PR in this conversation. A go
given while CI is pending holds for that PR: add the `merge-on-green` label (see step 3), or
merge as soon as a later check shows it green.

**Exception — automatic merge:** in a project whose `CLAUDE.md` has an explicit `Level: 3`
line, a PR that Opus categorised **Low** or **Medium** in the approved plan merges without the
go once every gate in `~/.claude/CLAUDE.md` → *PR risk category* is green. Re-check the category
against the final diff first: any high-risk file touched → it is **High**, wait for the go. A
**High** PR always waits for the owner's go for that PR. Report each automatic merge afterwards.

## 6. Merge and clean up

- Merge with the project's convention (`gh pr merge --merge|--squash|--rebase`; default to
  what the repository's recent history uses). Add `--delete-branch` only after the stacked
  check above.
- Pull the base branch locally and confirm the merge commit is there.
- If the repo uses git worktrees, do not delete a branch checked out in another worktree.
- Report: merged commit, branch deleted or kept, what the owner still has to do (deploy,
  release, apply migrations), and which environment now runs what, if the project has that.

## Never

- Never push to or merge into a production/release branch unless the project's own process
  says so and the user has given the go.
- Never skip hooks (`--no-verify`) or signing.
- Never merge with failing tests or an unresolved conflict marker (`grep -rn '<<<<<<<'`).
