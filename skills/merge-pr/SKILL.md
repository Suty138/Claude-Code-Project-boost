---
name: merge-pr
description: Safely merge a pull request into its base branch. The slow middle (update, tests, merge) runs in a background subagent while the owner keeps working; the go and every judgment call stay in the session. Use when the user says "merge it", "merge PR", or asks to land a branch. Handles conflicts, tests, stacked PRs and branch cleanup, and stops for the owner's go before the merge (except Low/Medium PRs in explicit Level 3 projects, which merge automatically once all gates are green).
argument-hint: "[PR number or branch; default: current branch's PR] [--here to run in the foreground]"
---

# /merge-pr

Land a pull request safely. Works in any repository: read the project's CLAUDE.md (and any
docs it points to) first, and where it states a rule for merging, testing or branching, that
rule wins over the defaults below.

Three phases: **A** in the session (fast), **B** in a background subagent (slow), **C** back in
the session when its report arrives. The subagent cannot ask the owner anything or link PRs, so
the go, the PR linking and every judgment call stay in the session.

## Phase A: in the session

1. **Identify.** Resolve the PR from `$ARGUMENTS`, else from the current branch (`gh pr view`).
   Report: number, title, head → base, state, mergeability, CI status, whether it is stacked (base
   is not the main branch) or has others stacked on it (`gh pr list --base <head-branch>`).
   Already merged or closed: say so and stop.
2. **Pre-flight.** `git status` clean wherever the head branch is checked out, and the local head
   branch has no unpushed commits (`git log origin/<head>..<head>` empty); otherwise stop and ask,
   never discard anything. Link the PR to this session (app `get_status`, then `bind_pr`) so CI
   failures and conflicts wake it.
3. **Mode.** `merge` if the owner already said "merge it" for this PR in this conversation, or the
   automatic rule in the Gate applies; otherwise `prepare` (update and test only, no merge).
4. **Foreground fallback.** If `$ARGUMENTS` contains `--here`, or the Agent tool with
   `run_in_background` is not available, do the Phase B steps yourself in the session, then the Gate.
5. **Launch.** Agent tool: `subagent_type: general-purpose`, `model: sonnet`,
   `run_in_background: true`, `isolation: worktree`, with the brief below filled in. Tell the owner in
   one line that it runs in the background and they can keep working. Stacked PRs: one after another,
   never two background merges of the same stack at once.

## Phase B: the subagent's brief

Fill in the placeholders and pass this text as the prompt:

> Land PR #<n>: head `<head>`, base `<base>`, mode `<merge|prepare>`, merge method `<merge|squash|rebase>`.
> Test commands: `<…>`. Project high-risk areas: `<list from CLAUDE.md>`. `.github/workflows/merge-on-green.yml`
> exists: `<yes|no>`. Read the repo's CLAUDE.md first. You cannot ask the owner anything (no
> AskUserQuestion, no app PR tools): every stop is a report, never a guess.
>
> 1. In your own worktree: `git fetch`, `git checkout --detach origin/<head>`, install dependencies if the
>    project needs them, merge `origin/<base>` (merge, not rebase, unless the project says otherwise).
> 2. Conflicts: resolve with the Edit tool only, never `sed`, `awk` or heredocs on source, migrations, SQL
>    or docs. Read both sides of every conflicted file; never take one side wholesale. A resolution that
>    needs a judgment about intent: stop, push nothing, report.
> 3. Push with `git push origin HEAD:<head>`, never force. Rejected: stop.
> 4. Verify: find the test commands (CLAUDE.md, README, `package.json`, Makefile, CI config) and run
>    everything that can run locally. Say which part needs a human or a browser and that it is not
>    green. A failing test: decide whether code or test is wrong, never loosen an assertion. Check CI
>    on the PR **once** (`gh pr checks`, no `--watch`, no sleep loops, no polling).
> 5. Rides along: does the project require docs, changelog or decision-log updates, and are they in the
>    diff? List migrations and deploy steps in the diff; never apply anything to production. Stacked
>    PRs: retarget every PR stacked on this one to the main branch **before** merging.
> 6. Re-check the risk category against the final diff: any high-risk file touched: stop, do not merge,
>    report "now High".
> 7. Mode `merge` only: CI green: merge with `gh pr merge` using the merge method above, then delete the
>    **remote** head branch, only after the stacked check (not the local branch, it may be checked out
>    in the owner's worktree). CI pending: `gh pr edit <n> --add-label merge-on-green` if the workflow
>    exists, else report "pending". CI red or unreachable: stop. Mode `prepare`: never merge.
> 8. Never: force-push, `--no-verify`, skip signing, `git reset --hard`, `git checkout -- .`, a bare
>    `git stash`, touch production, edit files with shell scripts, merge with failing tests or an
>    unresolved conflict marker (`grep -rn '<<<<<<<'`), or merge when the mode is `prepare`.
>
> Report, short, no logs: PR · mode · outcome (`merged <sha>` / `queued on green` / `prepared` /
> `stopped: <reason>`) · commits pushed · conflicts (one line each) · tests · CI · rides along
> (migrations, deploy, docs) · your worktree path · **Cleanup:** line (what you started and stopped,
> or "nothing started").

## Phase C: in the session, when the report arrives

- A report is a claim. Check `gh pr view <n> --json state,mergeCommit,labels,headRefOid` yourself,
  and read the Cleanup line; stop anything left running yourself and say so.
- `prepared`: show the Gate summary and wait for the go. On the go, merge in the session (quick: CI
  once, merge, delete the remote branch) or relaunch in mode `merge`.
- `stopped`: the session takes over from that step, in the foreground.
- `merged` or `queued`: pull the base branch where it is checked out locally if clean, remove the
  subagent's worktree with `git worktree remove` from outside it, and report as in Merge and clean up
  (queued is "queued to merge on green", not merged).

## Gate

Show a short summary: what the PR does, test results, CI status, anything not verified, anything
that follows the merge (migrations, deploy, release). Then **wait for the user's explicit go**
unless they already said "merge it" for this PR in this conversation. A go given while CI is
pending holds for that PR: add the `merge-on-green` label if the repo has the workflow (never
wait or poll in the session), else end the turn with one "Merge when green" button and check
once more next turn. CI not reachable (permission error): say so with the message, merge only on
the owner's explicit go.

**Exception, automatic merge:** in a project whose `CLAUDE.md` has an explicit `Level: 3` line, a
PR that Opus categorised **Low** or **Medium** in the approved plan merges without the go once
every gate in `~/.claude/CLAUDE.md` → *PR risk category* is green. Re-check the category against
the final diff first: any high-risk file touched means **High**, wait for the go. A **High** PR
always waits for the owner's go for that PR. Report each automatic merge afterwards.

## Merge and clean up

- Merge with the project's convention (`gh pr merge --merge|--squash|--rebase`; default to what
  the repository's recent history uses). Add `--delete-branch` only after the stacked check.
- Pull the base branch locally and confirm the merge commit is there. Never delete a branch
  checked out in another worktree.
- Report: merged commit, branch deleted or kept, what the owner still has to do (deploy, release,
  apply migrations), and which environment now runs what, if the project has that.

## Never

- Never push to or merge into a production/release branch unless the project's own process says
  so and the user has given the go.
- Never skip hooks (`--no-verify`) or signing.
- Never merge with failing tests or an unresolved conflict marker.
- Never merge from a subagent unless the mode `merge` was decided in the session.
