# Claude-Code-Project-boost — Plan

Level 3 (Project) · Status: active · Last updated: 2026-12-03

History before level 3 (brainstorm, PoC question and findings) stays in the Decision Log's
promotion rows; the PoC plan is kept as `docs/reviews/2026-11-30-poc-plan.md`.

## 1. Goal

Claude Code users on Linux, macOS and Windows can install the level-based project workflow from
the public repo with one command and use `/np`, `/npp` and `/npa` without editing anything but
their own environment section. The repo never contains the author's personal data.

## 2. Decisions & constraints

| # | Decision / constraint | Reason |
|---|---|---|
| D1 | The PoC code is the base of L3; nothing thrown away | The PoC answered its question: clean installs on Windows and Linux, end-to-end run on Linux |
| D2 | The repo stays public (exception to L3's "private repo") | Others should use it; see Decision Log D10 |
| D3 | No hosting; a release is a tag on `main` | Users clone the repo |
| D4 | Installer stays bash; Windows uses Git Bash | One installer for all OSes; a PowerShell installer is out of scope |

Budget: none · Hard deadline: none · Out of scope: a PowerShell installer, a plugin/marketplace
package (planned and parked: Phase 2, D14), automatic sync from the owner's `~/.claude`.

## 3. Target architecture

`install.sh` copies `skills/`, `agents/`, `templates/` and `hooks/` into `~/.claude`, filling in
`{{PROJECTS_ROOT}}`, and places the two example CLAUDE.md files without overwriting existing ones.
Everything else runs inside Claude Code.

## 4. Phases

Each phase ends with a gate; the next starts only when the gate is passed.

### Phase 0: Setup

- [x] Repository public on GitHub; local dev and test commands in `CLAUDE.md`
- [ ] CI (GitHub Actions) on Linux, macOS and Windows: hook tests + install dry run + a check that
      no `{{PROJECTS_ROOT}}` is left and no personal data pattern is in the tree — size M, **High**
      (CI config). Also closes the open macOS install test.
- [ ] Owner: protect `main` on GitHub (PRs only, CI required) — after CI exists
- [ ] Riskiest assumption: the installer runs on macOS's bash 3.2 — answered by the macOS CI job

Gate: CI green on all three OSes; `main` protected.

### Phase 1: First release

- [ ] Decide O1 and O3
- [ ] `docs/guides/`: a short user guide for the commands, if the README gets too long — size S
- [ ] Tag `v1.0` with `/release` after the owner's go

Gate: `v1.0` tagged; README install steps work as written on all three OSes.

### Phase 2: Plugin package (parked 2026-12-03, Decision Log D14)

**Parked by the owner; not scheduled.** The research and design below are kept for when it is
picked up. Before resuming: re-check the facts in 2a against the docs (they were read on
2026-12-02 with Claude Code 2.1.266), run spike S1, and get the owner's answers to O5–O8.

Ship the repo as a Claude Code plugin **next to** `install.sh`. Resuming this phase reverses
the "plugin/marketplace package: out of scope" line in §2 and §5.

**Risk category: High** for both PRs: the plugin turns the shell guard on by default, its setup
skill writes the safety rules of `global.CLAUDE.md` into the user's `~/.claude`, the manifests
carry an author name (personal data in public content), and PR-B changes CI config.

#### 2a. Facts settled before planning

Sources: the official docs, read 2026-12-02, and a throwaway plugin tried with Claude Code
2.1.266 in a temporary HOME on Windows.

| # | Question | Answer | Source |
|---|---|---|---|
| F1 | Is `${CLAUDE_PLUGIN_ROOT}` substituted inside `` !`command` ``? | **Not documented and not yet tested.** The docs substitute it in "the skill's markdown content", and "substitution runs once over the original file" before the commands run. That suggests yes, but the docs never say so. It is not exported as an env var to those commands. The live test failed because the CLI login had expired. **Spike S1 settles this.** | [skills#available-string-substitutions](https://code.claude.com/docs/en/skills#available-string-substitutions), [skills#inject-dynamic-context](https://code.claude.com/docs/en/skills#inject-dynamic-context), [plugins-reference#environment-variables](https://code.claude.com/docs/en/plugins-reference#environment-variables) |
| F2 | Which shell runs `` !`command` ``? | bash by default. The skill frontmatter `shell: powershell` switches it, but only when the PowerShell tool is on. Windows users therefore need Git Bash, as today. | [skills#frontmatter-reference](https://code.claude.com/docs/en/skills#frontmatter-reference) |
| F3 | Can a single-plugin repo be its own marketplace? | Yes. `.claude-plugin/marketplace.json` with a plugin entry `"source": "./"` next to `.claude-plugin/plugin.json`. **Tested:** `claude plugin marketplace add <dir>` and `claude plugin install tp@tp-market` installed it into `~/.claude/plugins/cache/<marketplace>/<plugin>/<version>/`. | [plugins/marketplace-reference#plugin-sources](https://code.claude.com/docs/en/plugins/marketplace-reference#plugin-sources), [plugin-marketplaces#create-a-marketplace](https://code.claude.com/docs/en/plugin-marketplaces#create-a-marketplace) |
| F4 | Does bare `/np` still work? | Yes, unless another command already uses the name. `/project-boost:np` always works. A user who also has the `install.sh` copy in `~/.claude/skills/np` gets a name clash. | [skills#how-a-skill-gets-its-command-name](https://code.claude.com/docs/en/skills#how-a-skill-gets-its-command-name) |
| F5 | How are updates detected? | If `version` is set in `plugin.json` (it wins) or in the marketplace entry, users stay on that version until it changes. Without `version`, the git commit SHA is the version. Auto-update is off by default for third-party marketplaces. Users update with `claude plugin marketplace update` and then `claude plugin update <plugin>@<marketplace>`. | [plugins/loading#how-claude-code-computes-the-version](https://code.claude.com/docs/en/plugins/loading#how-claude-code-computes-the-version), [discover-plugins#keep-plugins-updated](https://code.claude.com/docs/en/discover-plugins#keep-plugins-updated) |
| F6 | `userConfig` | Option types include `directory`. The user is prompted when the plugin is enabled. Values reach skill and agent content as `${user_config.KEY}` (non-sensitive values only) and hooks as `CLAUDE_PLUGIN_OPTION_<KEY>`. **Tested:** `claude plugin install … --config KEY=VALUE` sets a required option without a prompt. It is stored under `pluginConfigs` in `~/.claude/settings.json`, and a Windows path is kept with its backslashes. | [plugins-reference#user-configuration](https://code.claude.com/docs/en/plugins-reference#user-configuration) |
| F7 | Hooks | `hooks/hooks.json` uses the settings hook format. In **exec form** (`args` present), the hook runs with no shell. `${CLAUDE_PLUGIN_ROOT}` is expanded in `command` and `args`. On Windows, exec form needs a real `.exe`, and `node.exe` is one. | [hooks#exec-form-and-shell-form](https://code.claude.com/docs/en/hooks#exec-form-and-shell-form), [plugins-reference#hooks](https://code.claude.com/docs/en/plugins-reference#hooks) |
| F8 | Always-loaded rules | "A `CLAUDE.md` at the plugin root isn't loaded as context". The global and projects-root rules need a setup step. | [plugins-reference#standard-layout](https://code.claude.com/docs/en/plugins-reference#standard-layout) |
| F9 | `claude plugin validate` in CI | It exists: `claude plugin validate <path> [--strict] [--json]`, exit 1 on failure. **Tested:** it ran with no login in a fresh temporary HOME. A missing `author` or marketplace `description` is a warning, which `--strict` turns into a failure. | [plugins/cli-reference#plugin-validate](https://code.claude.com/docs/en/plugins/cli-reference#plugin-validate) |
| F10 | Where installed files live | `${CLAUDE_PLUGIN_ROOT}` is a cache directory per version and changes on every update ("don't write state there"). `${CLAUDE_PLUGIN_DATA}` persists. | [plugins-reference#environment-variables](https://code.claude.com/docs/en/plugins-reference#environment-variables), [plugins/loading#cleanup-of-previous-versions](https://code.claude.com/docs/en/plugins/loading#cleanup-of-previous-versions) |
| F11 | Plugin agents | They are scoped as `<plugin>:<agent>`, and the bare name works when unambiguous. They ignore `hooks`, `mcpServers` and `permissionMode`; our agents use none of these. | [sub-agents#write-subagent-files](https://code.claude.com/docs/en/sub-agents#write-subagent-files) |
| F12 | Setup skill only on demand | `disable-model-invocation: true` stops Claude from running it on its own. `/name` still works. | [skills#frontmatter-reference](https://code.claude.com/docs/en/skills#frontmatter-reference) |

#### 2b. Design

```mermaid
flowchart LR
  R[GitHub repo] -->|/plugin marketplace add + install| P[plugin cache<br/>CLAUDE_PLUGIN_ROOT]
  R -->|git clone + install.sh| H[~/.claude copies]
  P --> S[skills, agents, hooks.json]
  P -->|/project-boost:setup, after the user confirms| C[~/.claude/CLAUDE.md<br/>+ projects-root CLAUDE.md]
```

- **One source, two routes.** Skills and agents are written plugin-native. `install.sh` fills in
  the plugin placeholders at copy time: `${CLAUDE_PLUGIN_ROOT}` becomes `$HOME/.claude`, and
  `${user_config.projects_root}` becomes the root it is given. The two routes cannot drift apart.
- **`.claude-plugin/plugin.json`:** `name: project-boost`, `version` (the same as the release tag
  without the `v`), `description`, `author` (O6), `license: MIT`, `repository`, and
  `userConfig.projects_root` (`type: directory`, required). It replaces `{{PROJECTS_ROOT}}` in
  skills.
- **`.claude-plugin/marketplace.json`:** `name: project-boost`, `owner`, `description`, and one
  plugin entry with `"source": "./"`. Install with
  `/plugin marketplace add Suty138/Claude-Code-Project-boost`, then
  `/plugin install project-boost@project-boost`.
- **Skills:** `~/.claude/templates/…` becomes `${CLAUDE_PLUGIN_ROOT}/templates/…`, and
  `{{PROJECTS_ROOT}}` becomes `${user_config.projects_root}`. Skills with `` !`…` `` lines get
  `shell: bash`. If S1 shows no substitution inside `` !`…` ``, the context lines become
  instructions for Claude to run, and the inlined templates become "read this file" (closes O1).
  Templates and `claude-md/` keep `{{PROJECTS_ROOT}}`: Claude reads them as files, where nothing is
  substituted, so the skills tell it to fill in the configured root when it writes them out.
  Backslashes in a Windows root are normalised to `/` inside the bash lines.
- **`hooks/hooks.json`:** `PreToolUse`, matcher `Bash|PowerShell`, exec form
  `{"type":"command","command":"node","args":["${CLAUDE_PLUGIN_ROOT}/hooks/bash-guard.js"],"timeout":10}`.
  The block message stops naming `~/.claude/hooks/`. Under the plugin, the guard is **on by
  default** (O5).
- **New skill `setup`** (`disable-model-invocation: true`). It reads both
  `${CLAUDE_PLUGIN_ROOT}/claude-md/*.CLAUDE.md` files, says exactly which files it would write, and
  writes only after the user says yes. It follows `install.sh`'s rules: it never overwrites, and
  an existing file gets `CLAUDE.np-example.md` beside it to merge by hand. It fills in
  `{{PROJECTS_ROOT}}`. Re-running it after an update shows what changed in the shipped rules.
  Nothing writes into `${CLAUDE_PLUGIN_ROOT}`.
- **`install.sh` stays** (D4): for users who don't want plugins, and for the owner's hand-copied
  `~/.claude`. The README makes the plugin the first option. Installing both routes is
  unsupported because of the clash in F4; the README shows how to remove the `install.sh` copies.
- **Versioning:** set `version`, because a pinned version means users get only released states
  (F5). `/release` gains a step that sets `plugin.json` `version` to the tag.

#### 2c. Work packages

- [ ] **S1 spike** (owner, or this session after a fresh login; about 10 min): run the throwaway
      probe plugin with `claude --plugin-dir <probe>` in a real session. Confirm F1 (and the same
      for `${user_config.*}`), bare `/np` next to a user skill of the same name, plugin agent
      names in the `Agent` tool, and that the hook fires on Windows/Git Bash and Linux. The
      outcome is noted here and decides the skill design above.
- [ ] **PR-A `feature/plugin`, High.** Files: `.claude-plugin/plugin.json`,
      `.claude-plugin/marketplace.json`, `hooks/hooks.json`, `skills/setup/SKILL.md` (new),
      `skills/{np,npp,npa}/SKILL.md` (paths, root, `shell`), `skills/release/SKILL.md` (version
      step), `hooks/bash-guard.js` (message only), `install.sh` (two more placeholders; skip
      `.claude-plugin/`, `hooks/hooks.json` and `skills/setup` when copying), `tests/install.test.sh`,
      new `tests/plugin.test.sh`, `README.md`, `CLAUDE.md` (layout and commands),
      `docs/decisions/Changelog.md`, this plan. No migrations.
  - `tests/plugin.test.sh` (bash 3.2-safe): every `${CLAUDE_PLUGIN_ROOT}/…` path in skills and
    `hooks.json` exists. No `~/.claude/templates` and no `{{PROJECTS_ROOT}}` left in `skills/`.
    `plugin.json` `version` is not older than the newest `vX.Y` tag. If `claude` is on the
    PATH, it also runs `claude plugin validate . --strict` in a temporary HOME.
  - Install tests: no `${CLAUDE_PLUGIN_ROOT}` or `${user_config.` is left in an installed file,
    and the plugin-only files are not copied.
  - Hook test: one case run through `hooks.json`'s exec command line.
  - By hand on Windows and Linux: marketplace add, then install with `--config projects_root=…`,
    then `/np` (L2) and `/project-boost:setup` (both the yes and the no path) in a temporary HOME.
- [ ] **PR-B `feature/ci-plugin`, High (CI config).** Add a step to `.github/workflows/ci.yml`
      on all three OSes: `npm i -g @anthropic-ai/claude-code@<pinned>`, then
      `bash tests/plugin.test.sh`, which runs `claude plugin validate . --strict` with
      `HOME`/`USERPROFILE` set to a temporary directory. It depends on PR-A.
- [ ] README: the plugin route first, for Linux/macOS (Terminal), Windows (PowerShell or Git
      Bash; the `/plugin` commands are the same inside Claude Code), plus the CLI form
      `claude plugin marketplace add …` and `claude plugin install … --config projects_root=…`.
      Then `/project-boost:setup`, how to update (F5), and the "Windows needs Git Bash for the
      skills' load-time commands" note (F2). `install.sh` moves to "Alternative: without plugins".

Gate: S1 answered; PR-A and PR-B merged with the owner's sign-off; CI green; plugin installed
and `/np` run end to end on at least two OSes from the README as written.

## 5. Scope priorities (MoSCoW)

- **Must:** installer works on Linux, macOS, Windows; no personal data; README accurate
- **Should:** CI on all three OSes; tagged releases
- **Could:** a user guide in `docs/guides/`; an uninstall option
- **Won't (now):** PowerShell installer, plugin/marketplace package (planned and parked: Phase 2, D14),
  auto-sync from `~/.claude`

## 6. Open decisions

| # | Question | Options | Owner | Due |
|---|---|---|---|---|
| O1 | Keep the templates inlined in `/np` and `/npp`, or let Claude read them? (Inlined multi-line `` !`cat …` `` blocks turn into "run these commands first") | Inline / read | Owner | before v1.0 |
| O3 | License | MIT (current) / other | Owner | before v1.0 |
| O5 | Shell guard under the plugin (Phase 2, parked) | On by default (proposed; whether a user can turn off only the hook is not yet checked) / ship it as a separate opt-in plugin in the same marketplace | Owner | if Phase 2 resumes |
| O6 | `author` / marketplace `owner` name in the public manifests (Phase 2, parked) | The GitHub handle already in the repo URL, no email (proposed) / a project name | Owner | if Phase 2 resumes |
| O7 | Plugin and marketplace name (Phase 2, parked) | `project-boost` (proposed) / other | Owner | if Phase 2 resumes |
| O8 | Phase 2 before or after `v1.0`? (parked) | After v1.0, released as v1.1 (proposed: v1.0 stays the tested `install.sh` release) / before | Owner | if Phase 2 resumes |

## 7. Risks

| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| Personal data reaches the public repo | Medium | High, cannot be undone | High-risk area; diff scan before every commit; CI pattern check |
| Installer breaks on macOS bash 3.2 | Medium | Medium | macOS CI job |
| The owner's `~/.claude` and the repo drift apart | High | Low | Copy changes across in the same session; compare before a release |
| A user's existing setup is overwritten | Low | High | Installer never overwrites without `--force`, never a CLAUDE.md |
| Plugin users run the skills without the global rules (setup skipped) | High | Medium | `/np` checks for the rules' heading in `~/.claude/CLAUDE.md` and points to `/project-boost:setup` |
| `${CLAUDE_PLUGIN_ROOT}` is not substituted inside `` !`…` `` (F1) | Medium | Medium | Spike S1 before PR-A; fallback: Claude runs the commands itself |
| Plugin and `install.sh` copies both installed: bare `/np` hits the old copy | Medium | Low | README removal steps; `/project-boost:setup` warns if `~/.claude/skills/np` exists |

## 8. Definition of done (every item)

- Merged by PR with the hook tests and install dry run green; CI green once it exists.
- No personal data in the diff or commit metadata.
- Commands documented for all three OSes where they differ.
- Docs and this plan updated in the same PR.
