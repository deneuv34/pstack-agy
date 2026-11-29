# pstack-agy

[pstack](https://github.com/cursor/plugins/tree/main/pstack), poteto's Cursor plugin, for **Claude Code**, **pi**, **oh-my-pi**, and **Antigravity**. It is the same skills, agents, scripts, and guide as the original, mirrored byte for byte and re-synced every week.

pstack is by [Lauren Tan (poteto)](https://x.com/poteto). Read the [original README](./upstream/pstack/README.md) and the [pstack guide](./upstream/pstack/docs/guide/README.md) for what the skills do. This repository only ports them.

## Install

### Claude Code

```
/plugin marketplace add deneuv34/pstack-agy
/plugin install pstack@pstack-agy
```

Commands take the `pstack:` prefix, such as `/pstack:poteto-mode`. This tree is upstream's own Claude Code tree, so do not also install `pstack@cursor-plugins`. To update, run `/plugin marketplace update pstack-agy`, or turn on auto-update for the marketplace in `/plugin`.

### pi

```
pi install git:github.com/deneuv34/pstack-agy
```

Run a skill with `/skill:<name>`, such as `/skill:poteto-mode`. To update, run `pi update`. pi has no subagent tool, so pstack runs each subagent as a separate `pi --print` process. See [the pi adapter](./adapters/pi.md).

### oh-my-pi

```
omp plugin marketplace add deneuv34/pstack-agy
omp plugin install pstack@pstack-agy
```

Run a skill with `/skill:<name>`. To update, run `omp plugin marketplace update`, then `omp plugin upgrade pstack@pstack-agy`.

### Antigravity

```
git clone https://github.com/deneuv34/pstack-agy
agy plugin install ./pstack-agy/harness/antigravity
```

This installs pstack as a plugin in `~/.gemini/config/plugins/pstack/`. Run a skill with `/pstack:<name>`, such as `/pstack:poteto-mode`. A bare `/poteto-mode` does nothing, and `/swarm` is Antigravity's own swarm, so pstack's is `/pstack:swarm`. To update, run `git pull`, then the install command again. To remove pstack, run `agy plugin uninstall pstack`.

Without the `agy` CLI, run `node pstack-agy/scripts/install-antigravity.mjs` instead. It copies the skills and the two agents into `~/.gemini/config/skills/` and `~/.gemini/config/agents/`, with the docs beside them, and refuses to overwrite a skill or agent that it did not install. Start a new conversation, then run a skill with `/<name>`, such as `/poteto-mode`. Here pstack's `/swarm` takes the place of Antigravity's own. To update, run `git pull`, then the script again. To remove pstack, run the script with `--uninstall`. Use one way, not both.

### First run, every agent

Run `setup-pstack` once to pick your models. Each adapter says where that agent keeps the result. Then start real work with `poteto-mode`.

## How the port stays exact

| Path | What it is |
| --- | --- |
| `upstream/` | A byte-for-byte copy of `pstack/`, `harness/pstack/`, and the tree generator from `cursor/plugins`. `UPSTREAM.json` records the commit and version. Never edit it. |
| `adapters/` | One file per agent that maps Cursor's tool, subagent, model, and path names to that agent, in the shape of upstream's [Claude Code adapter](./upstream/pstack/docs/harness/claude-code.md). These files are the port. |
| `harness/<agent>/` | The tree each agent installs. `claude-code` is upstream's own tree. The others come from upstream's generator, run with that agent's adapter. Never edit them. |
| `scripts/sync.mjs` | Copies upstream into `upstream/`, then runs the build. |
| `scripts/build.mjs` | Builds `harness/`, and stamps upstream's version into every manifest. |
| `scripts/install-antigravity.mjs` | The Antigravity installer. |
| `scripts/release.mjs` | Tags `main` and publishes its GitHub release, with notes made from the history since the last release. |

A generated tree differs from upstream in these places only:

- The 22 skills that use Cursor names get one line under their title. It tells the agent to read its adapter first, the same line that upstream adds for Claude Code.
- `docs/harness/` holds that agent's adapter.
- The manifest is the one that agent reads: `.omp-plugin/plugin.json` for oh-my-pi, and `plugin.json` for pi and Antigravity.
- The `model:` line in `agents/poteto-agent.md` holds a Cursor slug. oh-my-pi would read it as its own model selector, and Antigravity takes a tier from each subagent call instead, so both trees drop the line.
- Antigravity gives an agent with no `tools` line read-only tools, and offers it as a main agent. So the Antigravity tree gives both agents `tools`, `inheritMcp`, `subagent: true`, and `mainAgent: false`.
- A link to a pstack file that a tree leaves out points at that file on GitHub, as upstream's generator does.

The build runs upstream's generator, so its checks run too. When upstream starts using a Cursor name that an adapter has no row for, or changes the generator in a way the build does not expect, the build fails instead of shipping a wrong tree.

## Weekly sync and releases

[`.github/workflows/sync-upstream.yml`](./.github/workflows/sync-upstream.yml) runs every Monday at 03:17 UTC, and on every push to `main`:

1. It copies the latest `pstack` from `cursor/plugins` `main` and rebuilds every tree.
2. When that changed anything, it commits the change. The message lists the upstream commits and the changed skill, agent, and script files.
3. When `main` ships something that the last release does not, it tags `main` and publishes a GitHub release. A change only to CI, scripts that no agent installs, or this README is not a release.
4. When the sync or the release fails, it opens an issue, or comments on the open one, with a link to the run.

Versions follow upstream, and every manifest carries upstream's version. The first release of an upstream version is tagged `v<version>`, such as `v0.15.49`. A later release on the same upstream version, such as an adapter fix, is tagged `v<version>+agy<n>`, such as `v0.15.49+agy1`, and leaves the manifests as they are.

Each release's notes are its changelog. They list this repository's commits and pull requests since the last release, then, for each sync in the release, the upstream commits and the changed skill, agent, and script files, and end with a link to the full comparison.

To sync and release now, run the workflow from the Actions tab. To sync locally, run `node scripts/sync.mjs`. To see the next tag and its notes without publishing, run `node scripts/release.mjs --dry-run`.

Build on Linux or macOS. On Windows the build works, but the trees lose the executable bit on scripts, so let CI make the commits.

## License

MIT, as upstream. See [LICENSE](./LICENSE).
