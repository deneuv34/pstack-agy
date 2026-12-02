# pstack in OpenCode

pstack skills use Cursor names. In OpenCode 2, read this file once per session, then map each Cursor name in a skill with the tables below. `<pstack>` means the folder that holds `skills/` and `docs/`, two levels above the SKILL.md you are following. The `skill` tool prints it as the skill's base directory, two levels down. If a Cursor field has no row, drop it and say so. Never pass a field or value the tool schema rejects.

The rows name OpenCode 2 tools. OpenCode 1 names some of them differently, such as `task` for `subagent` and `bash` for `shell`, and this tree does not support it. When your session lists another name for the same job, use that one. In Code Mode, a tool that is not listed on its own is still reachable through `execute`.

## Tools

| Cursor | OpenCode |
| --- | --- |
| `Task` | `subagent`, with `agent`, `description`, `prompt`, and `model` when a row below sets it. A new subagent starts with a fresh context, so the prompt carries everything it needs. Before each call, map the role's model with Models. When the role falls back, write the Models fallback line first, in that exact shape. |
| `AskQuestion` | `question`. In `opencode run` no one can answer, so take the default the skill names and say so. |
| Open a todolist, or copy steps into the todolist tool | `todowrite` when the session lists it. OpenCode turns it on only with `experimental.todo`. Otherwise keep the list in your reply and update it at each phase. |
| Run another pstack skill (`/name` or "the **name** skill") | `skill` with `id: "<name>"`, or `read` `<pstack>/skills/<name>/SKILL.md`, and follow it. Most pstack skills set `disable-model-invocation`, so OpenCode leaves them out of the skill list, but `skill` still loads them by id. When you tell the user to type it, write `@<name>`. |
| `Grep`, `Glob` | `grep`, `glob`. |

## Subagent fields

| Cursor | OpenCode |
| --- | --- |
| `subagent_type: generalPurpose` | `agent: "general"`. It cannot start subagents of its own. |
| `poteto-agent`, `comment-sicko` | `agent: "poteto-agent"`, `agent: "comment-sicko"`, the agents that pstack installs. |
| The `model:` line in `poteto-agent`'s file | The OpenCode tree drops it, so a subagent runs on the parent's model by default. Pass `model` on every `subagent` call that spawns `poteto-agent`, mapped with the Models table. |
| `readonly: true` | `agent: "explore"` when the job is reading and searching. Otherwise keep the agent. Either way the prompt says "do not edit files", and you check `git status` afterward. |
| `readonly: false` | `agent: "general"`. |
| `environment: "cloud"` | Its own worktree. Create it with `worktree_create` when the session lists it, otherwise with `git worktree add`, and tell the worker to work only there. Name the branch or commit the worker checks out. OpenCode has no cloud agents. |
| `environment: "local"` | Omit. |
| `cloud_base_branch: <b>` | Tell the worker to check out `<b>` first. |
| `run_in_background: true` | Omit. Every `subagent` call returns at once with a `sessionID`, and a `<background-result kind="subagent">` message arrives when the child goes idle. Start independent subagents in the same turn. Do not poll. |
| `resume` | `subagent` with the `sessionID` that the first call returned. A follow-up to a running child joins its current run. |
| `file_attachments` | List the paths in the prompt. |

A subagent cannot start subagents of its own unless the user raised `experimental.subagent_depth` above 1. When a step asks a subagent to spawn more, the subagent does that work itself, and says so.

## Models

A `model` value is `<provider>/<model>`, with `#<variant>` for a reasoning level, such as `anthropic/claude-opus-5-5#xhigh`. The variants are the model's own. When a call names a variant the model does not have, the tool error lists the ones it has: take the highest one at or below the effort you wanted, or omit the variant.

When a subagent runs on another model than the skill or the rule names, put one line in your reply before you start it, `Model fallback in OpenCode: <role> runs on <model>. <reason>.`, once per role per run. Do not stop or ask. `<model>` is the `provider/model` id it runs on, such as `openai/gpt-6.2-sol`: the one you pass, or the session's model, never a description such as "the session model". `<reason>` names the model the skill or rule asked for and why it is not used. For example: `Model fallback in OpenCode: feature runs on openai/gpt-6.2-sol. No provider here offers claude-opus-5-5.` Omitting `model` because no `pstack-models.md` exists still needs the line when the skill's default names a model.

| Cursor | OpenCode |
| --- | --- |
| `claude-<family>-<version>-<effort>[-fast]`, such as `claude-opus-5-5-xhigh` | `model: "<provider>/claude-<family>-<version>#<effort>"`, such as `anthropic/claude-opus-5-5#xhigh`. Drop `-fast`. Take the provider from the model picker (`/models`). If no provider offers the model, omit `model`, and write the fallback line. |
| A `gemini-*`, `gpt-*`, `grok-*`, or other slug | Split it the same way, with the last token as the variant: `gemini-4-neon-high` is `<provider>/gemini-4-neon#high`. If no provider offers the model, omit `model` so the subagent runs on the parent's model, and write the fallback line. |
| `auto` or `inherit-parent` | Omit `model`. |
| The `pstack-models.mdc` rule, `~/.cursor/rules/pstack-models.mdc` | `<config>/pstack-models.md`, where `<config>` is `$OPENCODE_CONFIG_DIR`, else `$XDG_CONFIG_HOME/opencode`, else `~/.config/opencode`, the folder pstack's installer used. OpenCode loads it only when the user lists it under `instructions` in `opencode.json`, so read it when a skill needs a role's model. If the file or the role's line is missing, use the skill's default slug. |
| A role value `<model> <effort>`, such as `anthropic/claude-opus-5-5 high` | `model: "<model>#<effort>"`. |

## setup-pstack

OpenCode loads no rule files, so `setup-pstack` writes a plain file that this adapter reads. Follow its steps with these changes:

- Detect. The detected models are the `provider/model` ids that the model picker (`/models`) lists, each with the variants it shows. Ask the user to confirm them. Write a real model as `<provider/model> <effort>`, such as `anthropic/claude-opus-5-5 xhigh`. The effort is the last token, so the budget step works as written.
- Defaults. Map each default slug with the rows above: `claude-opus-5-5-xhigh-fast` is the detected Opus 5.5 id with `xhigh`, `claude-opus-5-5-high-fast` is that id with `high`, `claude-fable-5-2-high` is the detected Fable 5.2 id with `high`, and `gemini-4-neon-high` is the detected Gemini 4 Neon id with `high`. A default with no detected id is `inherit-parent`.
- Write. Write `<config>/pstack-models.md`, with `<config>` resolved as in Models, with no frontmatter, then the comment lines, the `# budget` line, and one line per role from step 5. Overwrite the whole file. Never put the role lines in `AGENTS.md`.
- Confirm. Tell the user they can add that file's absolute path to `instructions` in `opencode.json` so every session has the role lines in context.

## Paths

| Cursor | OpenCode |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | `.opencode/skills/`, `~/.config/opencode/skills/`. OpenCode also reads `.claude/skills/` and `.agents/skills/`. |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | `~/.config/opencode/`, which holds `skills/` and `agents/` after pstack's installer script, with the version in `~/.config/opencode/pstack-install.json` and `<pstack>/plugin.json`. |
| `.cursor/rules/*.mdc`, always-applied rules | `AGENTS.md` in the project, or `~/.config/opencode/AGENTS.md` for every project, or a file listed under `instructions` in `opencode.json`. OpenCode never reads `.mdc` files. The model rule is the exception. See Models. |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | `<pstack>/<path>` when that file exists. The install ships the skills, `docs/guide/`, and `README.md`. Read the local copy and never fetch it. Give the user the URL when they need a link. |
| Transcripts in `~/.cursor/projects/<slug>/agent-transcripts/` | OpenCode keeps sessions in a database, not in files you can read. `opencode debug paths db` prints where. Use a session search tool when the session lists one, and git history otherwise. Say which you used. |

## Cursor-only features

OpenCode has no Cursor Automations, Bugbot, Cursor cloud agents, or built-in PR tool. When a step needs one, put one line in your reply, `Skipped in OpenCode: <step>. <reason>.`, then go on to the next step. Do not stop, ask, or retry. When a later step needs what the skipped step made, such as a URL or a key, leave a placeholder and name it in the line.

| Cursor | OpenCode |
| --- | --- |
| Cursor Automations: routines, `update_state` routine calls, `api2.cursor.sh/automations` webhooks, routine wakes, and `SendToUser` secret requests | Skip with the line. |
| Bugbot | Bugbot comments on a GitHub PR are ordinary review threads, so triage them with the forge command that the step gives. Skip a step that starts, waits for, or configures Bugbot when the PR has no Bugbot check or comment. |
| Cursor cloud agents | `environment: "cloud"` maps to a worktree, as in Subagent fields. Skip a step that needs the cloud agent itself, such as its dashboard status or its own machine. |
| A built-in PR tool | Use the forge command that the step gives, such as `gh pr create`. That is not a skip, so write no line. |
