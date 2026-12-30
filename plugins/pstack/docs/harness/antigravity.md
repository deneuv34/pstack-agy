# pstack in Antigravity

pstack skills use Cursor names. In Antigravity, read this file once per session, then map each Cursor name in a skill with the tables below. `<pstack>` means the folder that holds `skills/` and `docs/`, two levels above the SKILL.md you are following. If a Cursor field has no row, drop it and say so. Never pass a field or value the tool schema rejects.

The rows name the tools of the Antigravity App and the `agy` CLI. The Antigravity IDE uses older names for some of them, such as `view_file`, `grep_search`, `find_by_name`, and `task_boundary`. When your session lists another name for the same job, use that one.

## Tools

| Cursor | Antigravity |
| --- | --- |
| `Task` | `invoke_subagent`, with `TypeName`, `Role`, and `Prompt`, and `Model` and `Workspace` when a row below sets them. A subagent starts with a fresh context, so the brief carries everything it needs. Before each call, map the role's model with Models. When the role falls back, write the Models fallback line first, in that exact shape. |
| `AskQuestion` | `ask_question`. When the session has none, ask in plain text. |
| Open a todolist, or copy steps into the todolist tool | `update_steps`, which replaces the whole list each call, when the session offers it. Otherwise keep the list in your reply and update it at each phase. |
| Run another pstack skill (`/name` or "the **name** skill") | `read_file` `<pstack>/skills/<name>/SKILL.md` and follow it. When you tell the user to type it, write `/pstack:<name>`, which is how Antigravity exposes a plugin's skills. pstack's `swarm` skill is not Antigravity's own `/swarm` or its `swarm` tool. Never call the `swarm` tool for it. |
| `Grep`, `Glob` | `run_command` with `rg`. |

## Subagent fields

| Cursor | Antigravity |
| --- | --- |
| `subagent_type: generalPurpose` | `TypeName: "self"`. |
| `poteto-agent`, `comment-sicko` | `TypeName: "poteto-agent"` and `TypeName: "comment-sicko"`, the agents that pstack installs. Their files give them the file, command, web, and MCP tools. |
| The `model:` line in `poteto-agent`'s file | The Antigravity tree drops it. Pass `Model` on each `invoke_subagent` call, mapped with the Models table. |
| `readonly: true` | `TypeName: "research"` when the job is reading and searching. Otherwise `self`. Either way the brief says "do not edit files", and you check `git status` afterward. |
| `readonly: false` | `self`. |
| `environment: "cloud"` | `Workspace: "share"`, a new workspace on the same repository, like a git worktree. Antigravity has no cloud agents. Name the branch or commit the worker checks out. |
| `environment: "local"` | Omit. `Workspace` defaults to `inherit`. |
| `cloud_base_branch: <b>` | Tell the worker to check out `<b>` first. |
| `run_in_background: true` | Omit. `invoke_subagent` returns at once, and each subagent's reply arrives when it finishes. Invoke independent subagents in the same turn. |
| `resume` | `send_message` with `Recipient` set to the conversation ID that `invoke_subagent` returned for that subagent. When that fails, invoke a new subagent and paste the earlier result into its brief. |
| `file_attachments` | List the paths in the brief. |

## Models

Each conversation runs on the model chosen in the model selector, or with `--model` and `--effort` in the `agy` CLI. `invoke_subagent` accepts only the exact values listed in its `Model` schema enum for the current session. Every session lists the built-in tiers `inherit` (the default, the session model), `flash_lite`, `flash`, and `pro`. When the main conversation uses a Gemini model on a personal Google Account, the `Model` enum also lists the display labels of the enabled Gemini models from the model picker, such as `Gemini Neon (XHigh)`, `Gemini Carbon (High)`, `Gemini Helium (Medium)`, `Gemini Hydrogen (High)`, and `Orchestrator (Neon)`. Third-party models such as Claude, and raw CLI slugs such as `gemini-4-neon-high`, are never accepted unless the session's `Model` enum lists them.

To raise or lower a role's reasoning level per poteto-mode, change the parenthesized effort on `<Model> (<Effort>)` along `XHigh`, `High`, `Medium`, and `Low`, and clamp to the highest listed effort in that family at or below the target. Built-in tiers (`pro`, `flash`, `flash_lite`) and `Orchestrator (*)` entries have no separate effort suffix, so keep them unchanged.

When a subagent runs on another model or effort than the skill or the rule names, put one line in your reply before you start it, `Model fallback in Antigravity: <role> runs on <model>. <reason>.`, once per role per run. Do not stop or ask. `<model>` is the `Model` value you passed, or for `inherit` the session model's name from the model selector (such as `Gemini Neon (XHigh)`), never a description such as "the session model". `<reason>` names the model the skill or rule asked for and why it is not used. For example: `Model fallback in Antigravity: feature runs on Gemini Neon (XHigh). invoke_subagent does not offer claude-opus-5-5-xhigh-fast.` Still run one subagent per panel entry, naming in each brief the seat it fills.

For `arena cross-judge pool`, Antigravity's `invoke_subagent` runs only Gemini models and `inherit`. When the main conversation runs on Claude, a Gemini tier such as `pro` crosses vendors. When the main conversation runs on a Gemini model, no other vendor is available to `invoke_subagent`, so pick the first pool entry from a different Gemini family than the parent (or `pro` in a tier-only session) and note that the cross-vendor check could not cross vendors.

| Cursor | Antigravity |
| --- | --- |
| An exact value listed in this session's `invoke_subagent` `Model` enum, such as `Gemini Neon (High)`, `Gemini Helium (Medium)`, `pro`, `flash`, or `flash_lite` | Pass that exact value as `Model`. Write no fallback line. |
| A Gemini model label or legacy slug not in this session's `Model` enum, such as `Gemini Carbon (XHigh)`, `gemini-4-neon-xhigh`, or `gemini-helium medium` | First, match the same Gemini family in the `Model` enum at the requested effort, or at its highest listed effort below that target. When the `Model` enum lists only tiers or omits that family, map frontier models (`Gemini Carbon`, `Gemini Neon`, `Gemini Argon`, `Gemini Pro`, `Orchestrator`, `gemini-4-neon*`, `gemini-4-carbon*`, `gemini-*-pro*`) to `Model: "pro"`, fast models (`Gemini Helium`, `Gemini Hydrogen`, `Gemini Flash`, `gemini-helium*`, `gemini-4-hydrogen*`, `gemini-*-flash*`) to `Model: "flash"`, and Flash-Lite models (`Gemini Flash-Lite`, `gemini-*-flash-lite*`) to `Model: "flash_lite"`. Write the fallback line whenever the model or effort changed. |
| `claude-<family>-<version>-<effort>[-fast]`, `gpt-*`, `grok-*`, or any other non-Gemini slug not in the `Model` enum | `Model: "inherit"`, and write the fallback line. |
| `auto` or `inherit-parent` | `Model: "inherit"`. Write no fallback line. |
| The `pstack-models.mdc` rule, `~/.cursor/rules/pstack-models.mdc` | `~/.gemini/config/rules/pstack-models.md`, a rule with `trigger: manual` frontmatter so it does not load into non-pstack sessions. Read the file when a skill needs a role's model. If the file or the role's line is missing, use the skill's default slug. |

## setup-pstack

Antigravity discovers rules in `~/.gemini/config/rules/`, so `setup-pstack` writes its rule there with `trigger: manual` so it loads only when a pstack skill reads it or the user mentions it. Follow its steps with these changes:

- Detect. The detected models are the exact values in this session's `invoke_subagent` tool schema `Model` enum, excluding `inherit` (which `inherit-parent` and `auto` map to). Never run `agy models` or read the main model selector to add models outside `invoke_subagent`'s `Model` enum, because `invoke_subagent` rejects third-party models such as Claude and raw CLI slugs such as `gemini-4-neon-high`. Write each detected value verbatim, such as `Gemini Neon (XHigh)`, `Gemini Carbon (High)`, `Gemini Helium (Medium)`, `pro`, `flash`, or `flash_lite`. When the `Model` enum lists only the built-in tiers (`pro`, `flash`, `flash_lite`), tell the user that Antigravity exposes individual Gemini models to `invoke_subagent` only when the main conversation uses a Gemini model on a personal Google Account, so they can switch to a Gemini model and rerun `/pstack:setup-pstack` if they want exact Gemini models instead of tiers.
- Load current state. In step 2, keep valid `invoke_subagent` display labels (such as `Gemini Carbon (High)` or `Gemini Hydrogen (High)`) as user choices, and do not overwrite them with step 2's Cursor-slug `gemini-4-*` rule. When an existing rule holds legacy `<slug> <effort>` values from an older Antigravity setup, migrate Gemini entries (such as `gemini-4-neon high` or `gemini-helium medium`) to their matching detected `Model` enum value (exact label if listed, else tier `pro`, `flash`, or `flash_lite`), and mark unsupported entries (such as `claude-sonnet-5-5 high` or `claude-opus-5-5 high`) as needing a choice, suggesting the role's Antigravity default or `inherit-parent`. Tell the user every entry you migrated or marked.
- Defaults. Map the step 5 defaults to the first detected value in `invoke_subagent`'s `Model` enum for each role class, before applying the step 3 budget:
  - Primary roles (`feature, refactoring`, `bug-fix`, `perf-issue`, `hillclimb`, `judgment and prose`): `Gemini Neon (XHigh)`, else `Gemini Carbon (High)`, else `pro`.
  - `swarm workers`: `Gemini Helium (High)`, else `Gemini Hydrogen (High)`, else `flash`.
  - Panel roles (`arena runners`, `interrogate reviewers`): three distinct seats, `Gemini Carbon (High)` (else `pro`), `Gemini Neon (XHigh)` (else `Gemini Hydrogen (XHigh)`, else `inherit-parent`), and `Gemini Helium (High)` (else `Gemini Hydrogen (High)`, else `flash`). In a tier-only session this yields `pro, inherit-parent, flash`.
  - `arena cross-judge pool`: `Gemini Carbon (High), Gemini Neon (XHigh)` (keeping only detected families), else `pro`. Never put `inherit-parent` or `auto` in the cross-judge pool.
- Budget. In step 3b, a `<Model> (<Effort>)` value's family is the name before the parentheses (`Gemini Neon`, `Gemini Carbon`, `Gemini Helium`, `Gemini Hydrogen`), and its effort token is the parenthesized word (`XHigh`, `High`, `Medium`, `Low`). Move that word on `XHigh` > `High` > `Medium` > `Low` by the budget (`large` keeps it, `medium` lowers one step, `small` lowers two steps) and clamp to the family's highest detected effort at or below the target. Built-in tiers (`pro`, `flash`, `flash_lite`) and `Orchestrator (*)` entries have no effort suffix, so keep them unchanged across budgets. In step 3c, tell users in a tier-only session that built-in tiers do not scale with the budget, so pick `pro`, `flash`, `flash_lite`, or `inherit-parent` per role directly (and note for Claude users that `pro`, `flash`, and `flash_lite` are Gemini tiers, so use `inherit-parent` to run a role on the Claude conversation model).
- Write. Write `~/.gemini/config/rules/pstack-models.md` with the frontmatter `trigger: manual`, then the comment lines, the `# defaults: 3` line, the `# budget` line, and one line per role from step 5. Overwrite the whole file. Never put the role lines in `GEMINI.md` or `AGENTS.md`.
- Confirm. Tell the user the rule was written with `trigger: manual`, so it does not load into non-pstack sessions and pstack skills read it on demand. Explain that exact Gemini labels run directly when the session's `invoke_subagent` `Model` enum lists them (Gemini conversations on a personal Google Account), and map to their built-in tier (`pro`, `flash`, or `flash_lite`) in tier-only sessions (such as Claude conversations or Workspace accounts).

## Paths

| Cursor | Antigravity |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | `.agents/skills/`, `~/.gemini/config/skills/` |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | `~/.gemini/config/plugins/pstack/` after `agy plugin install`, with the version in `<pstack>/plugin.json`. |
| `.cursor/rules/*.mdc`, always-applied rules | `AGENTS.md` (or `GEMINI.md`) in the project, or `.agents/rules/*.md` with `trigger: always_on` frontmatter. Antigravity never reads `.mdc` files. The model rule is the exception. See Models. |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | `<pstack>/<path>` when that file exists. The plugin ships the skills, `docs/guide/`, and `README.md`. Read the local copy and never fetch it. Give the user the URL when they need a link. |
| Transcripts in `~/.cursor/projects/<slug>/agent-transcripts/` | Antigravity stores conversations in a binary format you cannot read. Use the conversation artifacts, such as task lists, plans, and walkthroughs, in `~/.gemini/antigravity/brain/<conversation-id>/` for the App and `~/.gemini/antigravity-cli/brain/<conversation-id>/` for the `agy` CLI, when they exist, and git history otherwise. `run_command` sees the current conversation's ID in `ANTIGRAVITY_CONVERSATION_ID`. Say which you used. |

## Cursor-only features

Antigravity has no Cursor Automations, Bugbot, Cursor cloud agents, or built-in PR tool. When a step needs one, put one line in your reply, `Skipped in Antigravity: <step>. <reason>.`, then go on to the next step. Do not stop, ask, or retry. When a later step needs what the skipped step made, such as a URL or a key, leave a placeholder and name it in the line.

| Cursor | Antigravity |
| --- | --- |
| Cursor Automations: routines, `update_state` routine calls, `api2.cursor.sh/automations` webhooks, routine wakes, and `SendToUser` secret requests | Skip with the line. |
| Bugbot | Bugbot comments on a GitHub PR are ordinary review threads, so triage them with the forge command that the step gives. Skip a step that starts, waits for, or configures Bugbot when the PR has no Bugbot check or comment. |
| Cursor cloud agents | `environment: "cloud"` maps to a shared workspace, as in Subagent fields. Skip a step that needs the cloud agent itself, such as its dashboard status or its own machine. |
| A built-in PR tool | Use the forge command that the step gives, such as `gh pr create`. That is not a skip, so write no line. |
