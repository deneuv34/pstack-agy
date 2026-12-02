# pstack in Antigravity

pstack skills use Cursor names. In Antigravity, read this file once per session, then map each Cursor name in a skill with the tables below. `<pstack>` means the folder that holds `skills/` and `docs/`, two levels above the SKILL.md you are following. If a Cursor field has no row, drop it and say so. Never pass a field or value the tool schema rejects.

The rows name the tools of the Antigravity App and the `agy` CLI. The Antigravity IDE uses older names for some of them, such as `view_file`, `grep_search`, `find_by_name`, and `task_boundary`. When your session lists another name for the same job, use that one.

## Tools

| Cursor | Antigravity |
| --- | --- |
| `Task` | `invoke_subagent`, with `TypeName`, `Role`, and `Prompt`, and `Model` and `Workspace` when a row below sets them. A subagent starts with a fresh context, so the brief carries everything it needs. Before each call, map the role's model with Models. When the role falls back, write the Models fallback line first, in that exact shape. |
| `AskQuestion` | `ask_question`. When the session has none, ask in plain text. |
| Open a todolist, or copy steps into the todolist tool | `update_steps`, which replaces the whole list each call, when the session offers it. Otherwise keep the list in your reply and update it at each phase. |
| Run another pstack skill (`/name` or "the **name** skill") | `read_file` `<pstack>/skills/<name>/SKILL.md` and follow it. When you tell the user to type it, write `/pstack:<name>` when `<pstack>` is under a `plugins/` folder, which is how `agy plugin install` puts it, and `/<name>` otherwise. pstack's `swarm` skill is not Antigravity's own `/swarm` or its `swarm` tool. Never call the `swarm` tool for it. |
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

Each conversation runs on the model chosen in the model selector, or with `--model` and `--effort` in the `agy` CLI. A subagent takes only a tier, `Model`: `inherit` (the default, the session model), `flash_lite`, `flash`, or `pro`, never a model slug or an effort. So a pstack role runs on the session model unless the table gives it a tier. When a subagent runs on another model than the skill or the rule names, put one line in your reply before you start it, `Model fallback in Antigravity: <role> runs on <model>. <reason>.`, once per role per run. Do not stop or ask. `<model>` is the session model's name from the model selector, such as `gemini-4-neon`, or the tier you passed, never a description such as "the session model". `<reason>` names the model the skill or rule asked for and why it is not used. For example: `Model fallback in Antigravity: feature runs on gemini-4-neon. No provider here offers claude-opus-5-5.` Efforts and exact models fall back to the session's. Still run one subagent per panel entry, naming in each brief the seat it fills.

| Cursor | Antigravity |
| --- | --- |
| `claude-<family>-<version>-<effort>[-fast]`, such as `claude-opus-5-5-xhigh` | `Model: "inherit"`. |
| A `gemini-*`, `gpt-*`, `grok-*`, or other slug | `Model: "inherit"`, except a Gemini Flash-Lite model, which is `"flash_lite"`, and another Gemini Flash model, which is `"flash"`. |
| `auto` or `inherit-parent` | `Model: "inherit"`. |
| The `pstack-models.mdc` rule, `~/.cursor/rules/pstack-models.mdc` | `~/.gemini/config/rules/pstack-models.md`, a rule with `trigger: always_on` frontmatter, so its role lines are already in context. If they are not, read the file. If the file or the role's line is missing, use the skill's default slug. |
| A role value `<model> <effort>`, such as `gemini-4-neon high` | The tier of `<model>`, mapped with the rows above. The effort is the session's. |

## setup-pstack

Antigravity loads every rule in `~/.gemini/config/rules/`, so `setup-pstack` writes its rule there. Follow its steps with these changes:

- Detect. The detected models are the ones the model selector lists. With the `agy` CLI, `agy models` prints their IDs, such as `gemini-4-neon-high` and `claude-opus-5-5-high`. Ask the user to confirm them. Write a real model as `<model> <effort>`, such as `gemini-4-neon xhigh`. The effort is the last token, so the budget step works as written.
- Defaults. Map each default slug the same way: `claude-opus-5-5-xhigh-fast` is `claude-opus-5-5 xhigh`, `claude-opus-5-5-high-fast` is `claude-opus-5-5 high`, `claude-fable-5-2-high` is `claude-fable-5-2 high`, and `gemini-4-neon-high` is `gemini-4-neon high`. A default the selector does not list is `inherit-parent`.
- Write. Write `~/.gemini/config/rules/pstack-models.md` with the frontmatter `trigger: always_on`, then the comment lines, the `# budget` line, and one line per role from step 5. Overwrite the whole file. Never put the role lines in `GEMINI.md` or `AGENTS.md`.
- Confirm. Tell the user that an Antigravity subagent takes only a tier, so a role set to a Gemini Flash model runs on that tier, and every other role runs on the model they pick for the conversation.

## Paths

| Cursor | Antigravity |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | `.agents/skills/`, `~/.gemini/config/skills/` |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | `~/.gemini/config/plugins/pstack/` after `agy plugin install`, with the version in `<pstack>/plugin.json`. After pstack's installer script, `~/.gemini/config/`, which holds `skills/` and `agents/`, with the version in `~/.gemini/config/pstack-install.json`. |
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
