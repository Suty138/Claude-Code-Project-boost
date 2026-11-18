---
name: prove-bug
description: Investigate a bug without changing code until the cause is proven - reproduce, list hypotheses with evidence, pin the cause with a failing test, propose a plan, then (after approval) fix and confirm by mutation. Use for any bug report, staging finding or "why does X happen".
argument-hint: "[bug description]"
---

# /prove-bug

**No code changes until the cause is proven.** Proof is a reproduction or a test that pins
the cause, not a plausible reading of the code. Works in any repository; use the project's
own test runner and conventions (see its CLAUDE.md / README).

## 1. Confirm and reproduce

- Restate the bug in one sentence: expected vs actual.
- Establish what is actually running: which branch/commit/deploy is the user looking at, and
  is the fix or feature you are about to reason about even deployed there? Check live
  evidence (served version, deploy status, logs), not docs.
- Reproduce it: a command, a browser session (screenshot it), a query, a request. If you
  cannot reproduce it, say so, and gather what you need (logs, versions, steps) before
  guessing. Docs and comments can be stale; configuration facts (addresses, hosts, DNS,
  secrets) are verified against the live config or code, not recalled from docs.
- If the user suspects a recent change, investigate that change first, then rule it in or
  out with evidence.

## 2. Hypotheses

List them as a table: **hypothesis | likelihood | evidence for | evidence against | how to
test it**. Rule them out one at a time by testing, not by argument; when one is ruled out,
say so and move to the next. Form new hypotheses from what the last test showed.

## 3. Pin the cause

- Write a **failing test** that fails for the right reason, or a minimal reproduction script.
  Show its failing output. Check the failure message names the cause, not an incidental
  error.
- Beware false greens: a test that asserts an argument instead of the round trip, a matcher
  that matches nothing, a bound that passes on 0, reading a field that does not exist, a
  timing dependency, a shared global between cases.
- Browser or timing tests: run in a visible, foreground tab (hidden tabs throttle timers).

## 4. Propose, then stop

Report: root cause (with the evidence), the proposed fix, what else it could affect, the
test that will guard it. **Wait for the user's approval** before any production-code change.

## 5. Fix and confirm by mutation

- Make the minimal fix. Run the new test: green. Run the wider suite: still green.
- **Mutation check**: temporarily revert the fix and confirm the new test fails, then
  restore it. Do this with a temporary WIP commit, `git diff` saved to a file, or a scratch
  worktree. Never `git checkout -- <file>` or a bare `git stash` over uncommitted work.
  Report that the test failed on the old code.
- Verify the original symptom is gone the way you reproduced it in step 1.
- Update docs/changelog the project requires for a fix.

## 6. Report

A short table: **finding | reproduced | cause | fixed | test name | mutation-checked |
verified**, then anything left open or suspicious nearby (note it; do not widen the fix).
