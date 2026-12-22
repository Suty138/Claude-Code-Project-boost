---
name: npa
description: New project archive — L1 brainstorm → saved to {{PROJECTS_ROOT}}/_ideas/; L2/L3 project → parked with a "where we stopped" note. Either way the state lives in files, so the session can then be archived. The session is then archived automatically. "/npa resume" works from ANY session (best a new one) — lists every parked project and archived idea and picks one up. Use when the user says "archive", "keep this idea", "park", "pause", "resume", "npa".
argument-hint: "[resume | reason]"
model: sonnet
---

# /npa — archive or park, and resume from anywhere

**The project's state lives in files, never in the chat.** After `/npa` the session can be
archived or deleted; `/npa resume` in any new session finds the work again. Never tell the owner
to resume "here" or in this session.

Use the context below instead of running `ls`/`grep`/`cat` to gather it again.

- Working directory: !`pwd`
- Level line here: !`grep -m1 '^Level:' CLAUDE.md 2>/dev/null || echo "none"`

Argument `resume` → **Resume**. Otherwise archive or park by the level here (no level line in the
session's own folder → L1).

## L1 → `_ideas`

1. Folder `{{PROJECTS_ROOT}}/_ideas/YYYY-MM-DD-<slug>/` (short, lowercase, hyphens;
   exists → add `-2`).
2. Write `IDEA.md`: first line `# <idea in one line>` (the listings show it); then what it is and
   for whom, options explored, what the owner liked and rejected and why, open questions, what a
   PoC would have to prove.
3. Copy the mockups and assets in one `cp`; list what was copied.
4. Close out (below).

## L2 / L3 → parked

1. One `AskUserQuestion`: the reason (suggest 2 from the conversation) and what would make it
   worth resuming.
2. Set `Status: parked` in the `CLAUDE.md` level line and in `docs/PLAN.md`.
3. Add to `docs/PLAN.md` a section **`## Where we stopped (YYYY-MM-DD)`** written so a new session
   needs nothing else: done, in progress (files, branch), next step, open questions, anything
   the owner promised to deliver.
4. Decision Log row: date, *Parked*, reason, resume trigger.
5. L3: commit on a branch `docs/park`; push it so the work is on GitHub; no PR unless asked.
6. Close out (below).

## Close out

Running `/npa` **is** the owner's standing OK to archive this session (their instruction,
2026-11-18). Don't ask again.

1. **Verify before archiving** — archiving ends the session and cleans up its worktree:
   - L1: every copied file exists in the `_ideas\…` folder (`ls` it) and `IDEA.md` is written.
   - L2: level line, PLAN *Where we stopped* and the Decision Log row are saved.
   - L3: `git status` clean on `docs/park` and the branch is pushed.
   Anything missing → fix it, or stop and report; **don't archive**.
2. Write the final message: where the state is saved (path), and *"Archiving this session now;
   `/npa resume` in a new session picks it up."*
3. Call the app's archive-session tool with `session_id: "self"` and reason
   `"Parked/archived with /npa"`. That ends the conversation; nothing may come after it.
   If the app refuses (session still busy, pinned), say so in one line and leave it.

## Resume

First gather both lists with the Bash tool (both calls at once).

Parked projects:

```bash
( cd "{{PROJECTS_ROOT}}" && { grep -l -m1 'Status: parked' */CLAUDE.md */*/CLAUDE.md 2>/dev/null | while IFS= read -r f; do echo "  - $(dirname "$f"): $(grep -m1 '^Level:' "$f")"; done; echo "  (end)"; } )
```

Archived ideas, newest first (`[Used for …]` marks a used one; no entries means there are no
ideas):

```bash
( cd "{{PROJECTS_ROOT}}/_ideas" 2>/dev/null && for d in $(ls -t); do u=$(grep -m1 '^Used for' "$d/IDEA.md" 2>/dev/null); echo "  - $d: $(head -1 "$d/IDEA.md" 2>/dev/null) ${u:+[$u]}"; done; echo "  (end)" )
```

1. From these lists, one `AskUserQuestion`: every parked project plus the archived ideas not
   yet used (newest first; at most 4 options, "Other" lets the owner name one further down).
   Nothing listed → say so and stop.
2. **Parked project:** `change_directory` to its folder. Set `Status: active` in the level line
   and PLAN; Decision Log row *Resumed* (date, why now); keep the *Where we stopped* section (it
   becomes history once the next step is done). Summarise it in 3–5 lines and propose the next
   step. If the owner wants the old chat: list its archived sessions for that folder
   (`list_sessions` with `include_archived`, matched on `cwd`) and offer to unarchive one.
3. **Archived idea:** it becomes an L2 PoC — follow `/np` → *L2 PoC* with this idea as the source
   (copy its files, PLAN §2 and Decision Log D1 from `IDEA.md`, append `Used for <name> on <date>.`).
