---
name: handoff
description: Handoff - saves where the work stands to HANDOFF.md, so it can be picked up cold by a new conversation, another session or another person. Keeps the shared handoff in folders that have handoff rules or other people working in them, and a private git-ignored one otherwise. Works in any session - chat, brainstorm, PoC, project. Use when the user says "/handoff", "/cp", "checkpoint", "save the state", "save where I stopped", "I'm taking a break", or wants to clear or close a session without losing the thread.
argument-hint: "[anything to make sure is in it]"
---

# Handoff

Skill version 1. Change it only in the copy in its source repository, then copy that out unchanged.

Writes one short file, from what is already in this conversation. Don't re-read other files or
explore to write it: a handoff should cost one or two calls. Anything the user typed along with the
request goes into it.

## 1. Shared or private

The folder's own instructions (`CLAUDE.md`, `AGENTS.md` or similar) always win over this skill. If
the user names a place, use it.

- **Shared:** the instructions say where handoffs go, or other people work in the folder. Keep the
  folder's or project's shared `HANDOFF.md`, or whatever the instructions name.
- **Private:** the user's own project or a chat. A folder synced only between the user's own devices
  is private too.

**Started automatically** (an idle checkpoint, nobody at the keyboard): never ask. Wherever this
skill says to ask, write and delete nothing instead and say so. The same if you are unsure in any
way about a shared handoff.

## 2a. Shared

- The handoff belongs in the folder of the project that was worked on, not in the root of the shared
  collection.
- Never add the private marker (`<!-- cp:state -->`): it would make one user's tool treat the file as
  its own. A file that still has it because the folder used to be private: remove that line.
- Read the file again right before writing, and merge: update what this work changed, preserve other
  people's entries. An entry this work completed or replaced may go, whoever wrote it, if its result
  stands in the status. Keep the file's existing heading and label style.
- Name the contributor; ask if it is unclear who that is.
- A sign that another editor is active or the sync is behind (a conflict copy, the file changed while
  you worked, the folder's instructions or the user say so): don't edit the file.
  Write a dated contributor note next to it, `Updates/YYYY-MM-DD-<contributor>-<topic>.md` unless the
  folder says otherwise.
- Never delete the file when the work is finished: update the status.
- Follow the folder's rules on what may not be stored, and any follow-up steps it defines.

## 2b. Private

The file is `HANDOFF.md` in the repository or worktree root, otherwise in the current folder.

**If `~/.claude/hooks/session-state.js` and Node exist**, get the path with:

```bash
node ~/.claude/hooks/session-state.js path
```

It prints the full path, makes git ignore the file and renames an older `STATE.md` of ours to it.
Write to the path it prints (an older copy of the hook prints `STATE.md`: use that and say the hook
needs updating). If it stops with an error, write nothing and tell the user the printed error. If
the cause is a `HANDOFF.md` that isn't ours and no instructions explain it, ask the user what to do:
never overwrite it.

**Untracked**, here and below, means `git ls-files -- ":(icase)<name>"` exits 0 and prints nothing.
If git fails in a folder that has a `.git` in it or above it, write and delete nothing and say so.
Outside a repository every file is untracked.

**Otherwise, by hand:** write over an existing `HANDOFF.md` only if it is untracked and starts with
the marker below; otherwise ask. In a repository, make sure git ignores it: add the line `/HANDOFF.md` to the file
that `git rev-parse --git-path info/exclude` prints (this also works in a worktree), unless
`git check-ignore HANDOFF.md` already matches. Nothing loads the file by itself then: say in the
report that the next session has to be asked to read it. No way to write files at all: put the
handoff in the reply for the user to keep.

If the file exists, read it first (its text may already be in context from the session start). Same
work: replace it. **Different work that isn't finished** (another session in this folder): keep it as
one line under *Parked*.

**An older `STATE.md` of ours beside the `HANDOFF.md` you are writing** (starts with the marker,
untracked): carry its unfinished work into `HANDOFF.md`, and only once that is written delete
`STATE.md`, or it comes back when `HANDOFF.md` is gone. Not when the file you write is `STATE.md`.

Everything finished and nothing open: write nothing, delete our file instead (`HANDOFF.md` or an
older `STATE.md`; only one that starts with the marker and is untracked) and say so.

## 3. Write it

At most ~40 lines of your own; never trim other people's entries to fit. A private file's first line
must be exactly the marker, or it is not loaded. A shared file has no marker.

```markdown
<!-- cp:state -->
# Current handoff: <what this is about>

**Date / contributor:** <date; name, may be left out in a private file>

**Status and verified outcomes:**
- <goal and what done means>
- <results, not the story of how>

**Files and tests:**
- <branch, PR, main files or links; what is NOT verified or not committed>

**Pending decisions or blockers:**
- <open question and who answers it>
- <decided, and why in a few words>

**Next action and responsible person:**
- <the very next step, concrete enough to start cold>

**Parked:**
- <other work: goal, next step>
```

- Leave out empty sections.
- Say what is unverified or uncommitted. A new session believes what stands here.
- Point to files that already hold the detail (a plan, a progress file); don't copy them.
- No secrets, passwords or tokens.
- In a chat with no files, the substance itself (conclusions, drafts, numbers) goes in: nothing
  else holds it.

## 4. Report

Two lines: the file's path and the next action; then that clearing or closing the conversation is
safe now. If the folder belongs to one session only (a brainstorm or a chat without a project), add
that the file is lost when the session is deleted.
