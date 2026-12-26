---
name: cp
description: Checkpoint - short name for the handoff skill. Use when the user says "/cp".
argument-hint: "[anything to make sure is in it]"
---

# /cp

Read `~/.claude/skills/handoff/SKILL.md` and follow it in full. Anything typed after `/cp` belongs to
that request.

If the file is missing, say that the `handoff` skill is not installed, and stop: don't improvise a
checkpoint.
