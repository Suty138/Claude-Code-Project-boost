---
name: merge-pr
description: Safely merge a pull request into its base branch. The slow middle (update, tests, merge) runs in the background `merger` agent while the owner keeps working; the go and every judgment call stay in the session. Use when the user says "merge it", "merge PR", or asks to land a branch. Handles conflicts, tests, stacked PRs and branch cleanup, and stops for the owner's go before the merge (except Low/Medium PRs in explicit Level 3 projects, which merge automatically once all gates are green).
argument-hint: "[PR number or branch; default: current branch's PR] [--here to run in the foreground]"
---

# /merge-pr

Land a pull request safely. Works in any repository: read the project's CLAUDE.md (and any
docs it points to) first, and where it states a rule for merging, testing or branching, that
rule wins over the defaults below.

Three phases: **A** in the session (fast), **B** the `merger` agent in the background (slow, its
rules live in `agents/merger.md`), **C** back in the session when its report arrives. The agent
cannot ask the owner anything or link PRs, so the go, the PR linking and every judgment call stay
in the session.

## Phase A: in the session

1. **Identify.** Resolve the PR from `$ARGUMENTS`, else from the current branch (`gh pr view`).
   Report: number, title, head → base, state, mergeability, CI status, whether it is stacked (base
   is not the main branch) or has others stacked on it (`gh pr list --base <head-branch>`).
   Already merged or closed: say so and stop.
2. **Pre-flight.** `git fetch` first. `git status` clean wherever the head branch is checked out,
   and, if a local head branch exists, `git log origin/<head>..<head>` empty (no local head branch,
   e.g. a PR from elsewhere: skip that check); otherwise stop and ask, never discard anything. Link
   the PR to this session (app `get_status`, then `bind_pr`) so CI failures and conflicts wake it.
3. **Mode.** `merge-go`: the owner already said "merge it" for this PR in this conversation.
   `merge-auto`: the automatic rule in the Gate applies, and only if every other gate in
   `~/.claude/CLAUDE.md` → *PR risk category* is already green, so only local tests and CI remain.
   `prepare` (update and test, no merge): everything else, and always when the base is a
   production/release branch unless the go names it.
4. **Foreground** (`$ARGUMENTS` contains `--here`, the `merger` agent is not installed, or the Agent
   tool with `run_in_background` is unavailable): in the session's checkout, merge `origin/<base>`
   into the checked-out head branch in place and plain `git push`, no detached checkout; otherwise
   follow `agents/merger.md` steps 2-9 yourself, then the Gate.
5. **Launch.** Agent tool: `subagent_type: merger`, `run_in_background: true`,
   `isolation: worktree`. Prompt = only the filled-in parameters, then "follow your agent
   definition": PR number, head, base, `headRefOid` (from `gh pr view --json headRefOid`), mode,
   merge method (the repo's convention), test commands, the project's high-risk list, whether the PR
   was already High at the go, whether `.github/workflows/merge-on-green.yml` exists. Tell the owner
   in one line that it runs in the background, they can keep working, and should not commit to the
   head branch meanwhile. Stacked PRs: one after another, never two background merges of the same
   stack at once.

## Phase C: in the session, when the report arrives

- A report is a claim. Check `gh pr view <n> --json state,mergeCommit,labels,headRefOid` yourself,
  and read the Cleanup line; stop anything left running yourself and say so.
- `prepared`: show the Gate summary and wait for the go. On the go, merge in the session (quick: CI
  once, merge, delete the remote branch) or relaunch in mode `merge-go`.
- `pending` (CI pending, no merge-on-green workflow): end the turn with one "Merge when green"
  button and check once next turn.
- `stopped`: the session takes over from that step, in the foreground.
- `merged` or `queued on green`: pull the base where it is checked out and clean. Report as in
  Merge and clean up (queued is "queued to merge on green", not merged).
- Every outcome: if the agent pushed and the remote head branch still exists, fast-forward the
  local head branch where it is checked out and clean (`git merge --ff-only origin/<head>`).
  Remove the agent's worktree with `git worktree remove` from outside it (a stopped run: once the
  session no longer needs it), then delete only the temporary branch its report names.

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
  the repository's recent history uses). Stacked PRs: retarget every PR stacked on this one to the
  main branch first; `--delete-branch` only after that.
- Pull the base branch locally and confirm the merge commit is there. Never delete a branch
  checked out in another worktree.
- Report: merged commit, branch deleted or kept, what the owner still has to do (deploy, release,
  apply migrations), and which environment now runs what, if the project has that.

## Never

- Never push to or merge into a production/release branch unless the project's own process says
  so and the user has given the go.
- Never skip hooks (`--no-verify`) or signing.
- Never merge with failing tests or an unresolved conflict marker.
- Never merge from the `merger` agent unless mode `merge-go` or `merge-auto` was decided in the session.
