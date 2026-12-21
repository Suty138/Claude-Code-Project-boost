---
name: npp
description: New project promote — moves the current project exactly one level up (L1 Brainstorm → L2 PoC → L3 Project) and creates what the new level needs, after the gate questions. Never goes down. Use when the user says "promote", "npp", "take this further", "make this a PoC / a real project".
argument-hint: "[optional note]"
---

# /npp — promote one level

Find the current level as `/np` does (the `Level:` line in `CLAUDE.md`; none in the session's
own folder → L1). Rules: `~/.claude/CLAUDE.md` → *Project levels*. **Never overwrite an
existing file.**

**Speed:** use the context below instead of `ls`/`cat`/`find`; for L1 → L2 write the files from
the inlined templates with `Write` (no reading them); ask the whole gate in **one**
`AskUserQuestion`, with suggested answers drawn from the conversation as options.

- Working directory: !`pwd`
- Level line: !`grep -m1 '^Level:' CLAUDE.md 2>/dev/null || echo "none"`
- Git: !`git rev-parse --is-inside-work-tree 2>/dev/null || echo "no git"`
- Files here: !`ls -A 2>/dev/null | head -30 | tr '\n' ' '; echo`

- Already L3 → there is no higher level; offer `/npa` to park.
- Asked to go down → refuse: levels only go up. Offer `/npa`.
- Parked → `/npa resume` first.

Run the gate. If an answer shows the project isn't ready (e.g. the PoC did not answer its
question), say so and advise against promoting; promote only if the owner insists, and record that.

## L1 → L2

Gate:
1. Which **one** idea goes forward? Which were dropped, and why (one line each)?
2. What must the PoC prove, and what evidence settles it?
3. Type, audience, languages.
4. Folder name.

Then: create `{{PROJECTS_ROOT}}/<name>`, **copy the mockups and assets from the session
folder in one `cp`** (list what was copied), write the three L2 files below with `Write` —
including PLAN §2 *Where it came from* and Decision Log D1 *Promoted L1 → L2* — then
`change_directory` there.

<template path="CLAUDE.md">
!`cat ~/.claude/templates/L2/CLAUDE.md`
</template>

<template path="docs/PLAN.md">
!`cat ~/.claude/templates/L2/docs/PLAN.md`
</template>

<template path="docs/decisions/Decision-Log.md">
!`cat ~/.claude/templates/L2/docs/decisions/Decision-Log.md`
</template>

## L2 → L3

Gate:
1. Did the PoC answer its question? Yes / no / partly, with the evidence from PLAN *Findings*.
2. Stack and hosting decided? Does it deploy, and where?
3. The PoC code: **base** of the real code / **reference only** (moved to `poc/`) / **thrown away**.
4. High-risk areas: auth, payments, migrations, DNS/mail, personal data — which apply?
5. GitHub repo name (private), budget, deadline.

Then a **separate** `AskUserQuestion` after the gate, on one topic, **"Which guides will this
project need?"**, as two `multiSelect` questions; picking none is fine:
- **Product:** Design (how the UX should look and feel) · Style (colours, fonts, logo) · Voice
  (tone, wording, languages).
- **Business & tech:** Competitor analysis (who else solves this, how we differ) · Monetization
  (free or paid; how and what to charge) · Tech stack (language, framework, architecture,
  hosting, licensing).

Mention in the question text any guide the PoC already makes obvious (e.g. the PoC settled the
stack) as a suggestion only; the owner's click is the answer. Keep the answer for the next step.

Then, in the same folder: snapshot the L2 plan to `docs/reviews/YYYY-MM-DD-poc-plan.md` (never
edited again); add the missing L3 files; replace `CLAUDE.md` and `docs/PLAN.md` with their L3
versions **carrying over every filled-in fact**, and in the new `docs/PLAN.md` record each chosen
guide as one unticked line in Phase 0 (`- [ ] Write the <name> guide (<covers>) →
docs/guides/<file>.md`, files `design.md`, `style.md`, `voice.md`, `competitors.md`,
`monetization.md`, `tech-stack.md`); none chosen → delete the template's placeholder line and the
gate's guides sentence. Write no guide now: they are written later, before Phase 1 code. Show
the owner the diff first; then the git
and GitHub steps of `/np` → *L3 Project* (model check, identity check, private repo after
confirming). Before the first commit, make sure `.gitignore` (create it if missing) has the line
`/STATE.md`: a `/cp` checkpoint saved before `git init` would otherwise be committed. First commit:
everything else, including the PoC as decided.

## Every promotion

- Level line: `Level: N (…) · since <today> · Status: active`, and directly under it
  `Templates: M` (M = the highest step number in `~/.claude/templates/UPGRADES.md`; read its
  headings with !`grep '^## Step' ~/.claude/templates/UPGRADES.md 2>/dev/null || echo "UPGRADES.md missing: run install.sh --force; ask the owner, do not write a stamp"`).
  If that says `UPGRADES.md missing`, don't guess M: say so, ask the owner and write no stamp.
- Decision Log row: date, from → to, gate answers, what was carried over, what was left behind.
- Report: files created / carried over / left behind, and the open `{{…}}` that matter most.
