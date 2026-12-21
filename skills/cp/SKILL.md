---
name: cp
description: Checkpoint - saves where the work stands to STATE.md in the current folder, so the conversation can be cleared and picked up again cheaply. Works in any session - chat, brainstorm, PoC, project. With the optional hook enabled, the file is loaded automatically after /clear or in a new session in the same folder. Use when the user says "/cp", "checkpoint", "save the state", "I'm taking a break", or wants to clear or close a session without losing the thread.
argument-hint: "[anything to make sure is in it]"
---

# /cp

Writes one short file, from what is already in this conversation. Don't re-read files or explore
to write it: the checkpoint should cost one or two calls.

## 1. Get the path

**Check first where handovers go.** If the folder's own instructions (`CLAUDE.md`, `AGENTS.md` or
similar) already define that, follow those and don't write `STATE.md`. The same for a folder that
other people also work in, where several users would overwrite one `STATE.md`: use that folder's
handover file, or ask. A folder synced only between the user's own devices is fine. In step 3, name
the file you wrote instead.

Otherwise:

```bash
node ~/.claude/hooks/session-state.js path
```

It prints the full path of `STATE.md` (repository or worktree root, otherwise the current folder)
and makes git ignore it. If the script itself stops with an error (a `STATE.md` that isn't ours, a
repository git cannot read, …), tell the user the printed error and write nothing.

**Hook file not installed, or no Node:** write `STATE.md` to the repository or worktree root,
otherwise the current folder. Don't overwrite one that git tracks or that doesn't start with the
marker below. In a repository, make sure git ignores it: add the line `/STATE.md` to the file that
`git rev-parse --git-path info/exclude` prints (this also works in a worktree), unless
`git check-ignore STATE.md` already matches. Nothing loads the file by itself then: in step 3, say
that the next session has to be asked to read it.

## 2. Write it

If the file exists, read it first (its text may already be in context from the session start).
Same work → replace it. **Different work that isn't finished** (another session in this folder) →
keep that work as one line under *Parked*: goal, next step.

At most ~40 lines. The first line must be exactly the marker, or the file is not loaded:

```markdown
<!-- cp:state -->
# <what this is about>

**Goal:** <one sentence, and what done means>
**Where:** <branch, PR, main files or links; "chat only" if none>

## Done
- <result, not the story of how>

## Next
1. <the very next step, concrete enough to start cold>

## Decided
- <decision, and why in a few words>

## Open
- <question or blocker, and who answers it>

## Parked
- <other work: goal, next step>
```

- Leave out empty sections.
- Say what is **not** verified or not committed. A new session believes what stands here.
- Point to files that already hold the detail (`docs/PLAN.md`, `PROGRESS.md`); don't copy them.
- No secrets, passwords or tokens.
- In a chat with no files, the substance itself (conclusions, drafts, numbers) goes in: nothing
  else holds it.

If everything is finished and nothing is open, delete our `STATE.md` instead and say so.

## 3. Report

Two lines: the file's path and the *Next* step; then "`/clear` is safe now". If this folder belongs
to one session only (an L1 brainstorm or a chat without a project), add that the file is lost when
the session is deleted.
