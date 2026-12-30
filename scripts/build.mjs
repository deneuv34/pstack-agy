#!/usr/bin/env node

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = join(import.meta.dirname, "..");
const UPSTREAM = join(ROOT, "upstream");
const HARNESS = join(ROOT, "harness");
const GENERATOR = "scripts/generate-pstack-harness-trees.mjs";

// agentFields sets keys in agents/*.md frontmatter that these agents would misread or miss: null drops the key.
const TREES = {
  pi: {
    label: "pi",
    manifests: ["plugin.json"],
    swaps: lookup(
      "search `~/.pi/agent/` and `.pi/` for a file whose path ends in `harness/pi/skills/poteto-mode/SKILL.md`. If more than one file matches, use the copy whose `harness/pi/plugin.json` has the highest `version`.",
    ),
  },
  // .omp-plugin makes omp read the tree as an omp-native plugin, whose agent `model:` it parses as an omp selector.
  omp: {
    label: "oh-my-pi",
    manifests: [".omp-plugin/plugin.json"],
    agentFields: { model: null },
    swaps: lookup(
      "search `~/.omp/plugins/` for a file whose path ends in `skills/poteto-mode/SKILL.md`. If more than one file matches, use the copy whose `.omp-plugin/plugin.json` has the highest `version`.",
    ),
  },
  antigravity: {
    label: "Antigravity",
    dest: join("plugins", "pstack"),
    manifests: ["plugin.json"],
    agentFields: {
      // Upstream sets a Cursor slug that Antigravity rejects. Pass Model on each invoke_subagent call instead.
      model: null,
      // Without `tools` an Antigravity agent gets read-only tools, so poteto-agent could not edit or run anything.
      // A name that is not an Antigravity tool stops the agent from starting. MCP tools come from inheritMcp.
      tools: "[read_file, edit_file, write_file, run_command, manage_task, search_web, send_message]",
      inheritMcp: "true",
      // Keeps the agents out of the main-agent picker, as subagents everywhere else.
      subagent: "true",
      mainAgent: "false",
    },
    // Keep every pstack skill manual-only (/pstack:<name>) in Antigravity so none stay in the model's skill catalog.
    skillFields: { "disable-model-invocation": "true" },
    swaps: lookup(
      "search `~/.gemini/config/plugins/` for a file whose path ends in `skills/poteto-mode/SKILL.md`. If more than one file matches, use the one under `plugins/pstack/`, which `agy plugin install` keeps current.",
    ),
  },
  opencode: {
    label: "OpenCode",
    manifests: [],
    agentFields: {
      // OpenCode 2 takes `provider/model#variant`, and a Cursor slug there fails the subagent. A subagent with no model runs on its parent's.
      model: null,
      // A key OpenCode 2 does not know makes it read the whole file as a V1 agent. Its subagents always run in the background.
      is_background: null,
      // A custom agent defaults to `primary`, which the `subagent` tool refuses to start.
      mode: "subagent",
    },
    swaps: lookup(
      "call the `skill` tool with `id: \"poteto-mode\"`. It loads the skill and prints the folder that holds its `SKILL.md`.",
      "If the tool cannot load it, stop and tell your parent.",
    ),
    async afterBuild(dest, { version }) {
      cpSync(join(ROOT, "adapters", "opencode-plugin.js"), join(dest, "index.js"));
      // No scripts or dependencies: OpenCode 2's standalone binary fails git prepare scripts when installing a plugin.
      const pkg = {
        name: "pstack-opencode",
        version,
        private: true,
        description: "pstack (cursor/plugins) for OpenCode 2",
        license: "MIT",
        type: "module",
        exports: {
          ".": "./index.js",
          "./server": "./index.js",
        },
      };
      writeFileSync(join(dest, "package.json"), `${JSON.stringify(pkg, null, 2)}\n`);
      await verifyOpenCodePlugin(dest);
    },
  },
};

// The claude-code tree is upstream's own, changed only by these swaps.
const CLAUDE_CODE = {
  swaps: {
    ...withSwap(lookup(
      "search `~/.claude/plugins/` and `~/.claude/skills/` for a file whose path ends in `skills/poteto-mode/SKILL.md`. If more than one file matches, use the copy under `~/.claude/plugins/` whose `.claude-plugin/plugin.json` has the highest `version`.",
    ),
    // Claude Code takes only an alias here. Upstream's Cursor slug makes it fall back to another model when the parent passes none.
    "agents/poteto-agent.md", ["\nmodel: claude-opus-5-5-xhigh-fast\n", "\nmodel: opus\n"]),
    // Upstream's Claude Code adapter says only "say so" when a model falls back, which agents skip.
    "docs/harness/claude-code.md": [
      [
        "| The `model:` line in `poteto-agent`'s file | It holds a Cursor slug. Pass `model` and `effort` on every `Agent` call that spawns `pstack:poteto-agent`, mapped with the Models table, so that slug never reaches the API. |",
        "| The `model:` line in `poteto-agent`'s file | The Claude Code tree sets it to `opus`. Still pass `model` and `effort` on every `Agent` call that spawns `pstack:poteto-agent`, mapped with the Models table. |",
      ],
      [
        "| `Task` | `Agent` |",
        "| `Task` | `Agent`. Before each call, map the role's model with Models. When the role falls back, write the Models fallback line first, in that exact shape. |",
      ],
      [
        "| A `gemini-*` or other non-Claude slug | Omit `model` so the agent runs on the session model, and say so. |",
        "| A `gemini-*` or other non-Claude slug | Omit `model` so the agent runs on the session model, and write the fallback line below. |",
      ],
      [
        "| A role value `<model> <effort>`, such as `opus high` | `model: \"opus\"` and `effort: \"high\"`. |\n",
        "| A role value `<model> <effort>`, such as `opus high` | `model: \"opus\"` and `effort: \"high\"`. |\n\n" +
          "When a subagent runs on another model than the skill or the rule names, put one line in your reply before you start it, `Model fallback in Claude Code: <role> runs on <model>. <reason>.`, once per role per run. Do not stop or ask. " +
          "`<model>` is the model it runs on, such as `opus` or `claude-opus-5-5`, never a description such as \"the session model\". `<reason>` names the model the skill or rule asked for and why it is not used. For example: `Model fallback in Claude Code: swarm workers runs on claude-opus-5-5. gemini-4-neon is not a Claude model.`\n",
      ],
    ],
  },
};

// poteto-agent's prompt tells it where to find poteto-mode when its parent gives no path. The agent never reads the
// adapter, so it follows that Cursor path as written and stops. Each tree swaps in where its agent installs pstack.
function lookup(search, missing = "If no such file exists, stop and tell your parent.") {
  return {
    "agents/poteto-agent.md": [
      [
        "search `~/.cursor/plugins/` for a file whose path ends in `skills/poteto-mode/SKILL.md`. If more than one file matches, use the copy whose `.cursor-plugin/plugin.json` has the highest `version`.",
        search,
      ],
      ["If no such file exists, stop and tell your parent.", missing],
    ],
  };
}

function withSwap(swaps, path, pair) {
  return { ...swaps, [path]: [...(swaps[path] ?? []), pair] };
}

// Each swap must match, so an upstream change fails the build instead of shipping a Cursor path.
function swapText(dir, swaps) {
  for (const [name, pairs] of Object.entries(swaps)) {
    const path = join(dir, name);
    let text = readFileSync(path, "utf8");
    for (const [from, to] of pairs) {
      if (!text.includes(from)) throw new Error(`${name} no longer contains ${from}. Update its swaps in scripts/build.mjs.`);
      text = text.replace(from, to);
    }
    writeFileSync(path, text);
  }
}

// Each swap must match, so an upstream change to the generator fails the build instead of producing a wrong tree.
function patch(source, name, { label, manifests }) {
  const swaps = [
    [`const TREE = "claude-code";`, `const TREE = ${JSON.stringify(name)};`],
    [`const ADAPTER = "docs/harness/claude-code.md";`, `const ADAPTER = "docs/harness/${name}.md";`],
    [`const MANIFESTS = ["plugin.json", ".claude-plugin/plugin.json"];`, `const MANIFESTS = ${JSON.stringify(manifests)};`],
    // The adapter line every wrapped SKILL.md gets. The replaceAll below renames the agent in it.
    ["`In Claude Code, read [the Claude Code adapter]", "`In Claude Code, read [the Claude Code adapter]"],
  ];
  // Upstream assumes POSIX paths. On Windows its file keys come out with backslashes, so turn them into slashes.
  // ponytail: local Windows runs only; CI builds on Linux and never applies this. Windows loses the executable bit.
  if (process.platform === "win32") swaps.push(["[relative(PSTACK, path), file(path)]", '[relative(PSTACK, path).replaceAll("\\\\", "/"), file(path)]']);
  for (const [from, to] of swaps) {
    if (!source.includes(from)) throw new Error(`${GENERATOR} no longer contains ${from}. Update scripts/build.mjs.`);
    source = source.replace(from, to);
  }
  return source.replaceAll("Claude Code", label);
}

function setFrontmatter(path, label, fields) {
  const text = readFileSync(path, "utf8");
  const match = text.match(/^---\n([\s\S]*?\n)---\n/);
  if (!match) throw new Error(`${label} has no frontmatter. Update setFrontmatter.`);
  // Each key owns its line and the indented lines under it, such as a YAML list.
  const entries = match[1].split(/\n(?=\S)/).filter(Boolean);
  for (const [key, value] of Object.entries(fields)) {
    const index = entries.findIndex((entry) => entry.startsWith(`${key}:`));
    if (value === null) {
      if (index !== -1) entries.splice(index, 1);
    } else if (index === -1) entries.push(`${key}: ${value}`);
    else entries[index] = `${key}: ${value}`;
  }
  const frontmatter = `${entries.map((entry) => entry.replace(/\n$/, "")).join("\n")}\n`;
  // A key in a shape the rewrite missed would ship the Cursor value, so fail instead.
  for (const [key, value] of Object.entries(fields)) {
    const lines = frontmatter.split("\n").filter((line) => line.startsWith(`${key}:`));
    const want = value === null ? [] : [`${key}: ${value}`];
    if (lines.join("\n") !== want.join("\n")) throw new Error(`${label} has ${JSON.stringify(lines)} for ${key}. Update setFrontmatter.`);
  }
  writeFileSync(path, `---\n${frontmatter}---\n${text.slice(match[0].length)}`);
}

function setAgentFields(dir, fields) {
  for (const name of readdirSync(dir).filter((name) => name.endsWith(".md"))) {
    setFrontmatter(join(dir, name), `agents/${name}`, fields);
  }
}

function setSkillFields(dir, fields) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name, "SKILL.md");
    if (existsSync(path)) setFrontmatter(path, `skills/${name}/SKILL.md`, fields);
  }
}

async function verifyOpenCodePlugin(dest) {
  const { default: plugin } = await import(pathToFileURL(join(dest, "index.js")).href);
  assert.equal(plugin.id, "pstack");
  assert.equal(typeof plugin.setup, "function");

  const runSetup = async (skills = new Map(), agents = new Map()) => {
    const ctx = {
      skill: {
        async transform(edit) {
          edit({
            get: (id) => skills.get(id),
            add: (skill) => {
              if (skills.has(skill.id)) throw new Error(`duplicate skill ${skill.id}`);
              skills.set(skill.id, skill);
            },
          });
        },
      },
      agent: {
        async transform(edit) {
          edit({
            get: (id) => agents.get(id),
            update: (id, update) => {
              const item = agents.get(id) ?? { id };
              update(item);
              agents.set(id, item);
            },
          });
        },
      },
    };
    await plugin.setup(ctx);
    return { skills, agents };
  };

  const { skills, agents } = await runSetup();

  const expectedSkills = readdirSync(join(dest, "skills"))
    .filter((name) => existsSync(join(dest, "skills", name, "SKILL.md")))
    .sort();
  assert.deepEqual([...skills.keys()].sort(), expectedSkills);
  for (const id of expectedSkills) {
    const skill = skills.get(id);
    assert.equal(skill.id, id);
    assert.equal(skill.name, id);
    assert.equal(skill.path, join(dest, "skills", id, "SKILL.md"));
    assert.equal(existsSync(skill.path), true, `skill ${id} path does not exist: ${skill.path}`);
    assert.equal(typeof skill.description, "string", `skill ${id} missing description`);
    assert.ok(skill.description.trim().length > 0, `skill ${id} has empty description`);
    assert.ok(!/^[>|][+-]?(?:\s|$)/.test(skill.description), `skill ${id} has unparsed YAML block indicator`);
    assert.ok(!skill.description.includes('\\"'), `skill ${id} has unescaped \\\\" in description`);
    assert.equal(typeof skill.content, "string");
    assert.ok(skill.content.trim().length > 0, `skill ${id} has empty content`);
  }

  assert.equal(skills.get("setup-pstack")?.autoinvoke, undefined);
  assert.equal("autoinvoke" in skills.get("setup-pstack"), false);
  assert.equal(skills.get("poteto-mode")?.autoinvoke, false);

  const expectedAgents = readdirSync(join(dest, "agents"))
    .filter((name) => name.endsWith(".md"))
    .map((name) => name.slice(0, -3))
    .sort();
  assert.deepEqual([...agents.keys()].sort(), expectedAgents);
  for (const id of expectedAgents) {
    const agent = agents.get(id);
    assert.equal(agent.name, id);
    assert.equal(agent.mode, "subagent");
    assert.equal(typeof agent.description, "string");
    assert.ok(agent.description.trim().length > 0, `agent ${id} has empty description`);
    assert.equal(typeof agent.system, "string");
    assert.ok(agent.system.trim().length > 0, `agent ${id} has empty system prompt`);
  }

  const existingSkill = { id: "poteto-mode", name: "custom" };
  const existingAgent = { id: "poteto-agent", name: "custom" };
  const preserved = await runSetup(
    new Map([["poteto-mode", existingSkill]]),
    new Map([["poteto-agent", existingAgent]]),
  );
  assert.equal(preserved.skills.get("poteto-mode"), existingSkill);
  assert.equal(preserved.agents.get("poteto-agent"), existingAgent);
}

rmSync(HARNESS, { recursive: true, force: true });
cpSync(join(UPSTREAM, "harness", "pstack", "claude-code"), join(HARNESS, "claude-code"), { recursive: true });
swapText(join(HARNESS, "claude-code"), CLAUDE_CODE.swaps);

const { version } = JSON.parse(readFileSync(join(UPSTREAM, "pstack", "plugin.json"), "utf8"));

const generator = readFileSync(join(UPSTREAM, GENERATOR), "utf8");
for (const [name, tree] of Object.entries(TREES)) {
  const dest = join(ROOT, tree.dest ?? join("harness", name));
  const stage = mkdtempSync(join(tmpdir(), `pstack-${name}-`));
  try {
    cpSync(join(UPSTREAM, "pstack"), join(stage, "pstack"), { recursive: true });
    cpSync(join(ROOT, "adapters", `${name}.md`), join(stage, "pstack", "docs", "harness", `${name}.md`));
    mkdirSync(join(stage, "scripts"));
    writeFileSync(join(stage, GENERATOR), patch(generator, name, tree));
    process.stdout.write(`${name}: `);
    execFileSync(process.execPath, [join(stage, GENERATOR)], { stdio: "inherit" });
    rmSync(dest, { recursive: true, force: true });
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(join(stage, "harness", "pstack", name), dest, { recursive: true });
  } finally {
    rmSync(stage, { recursive: true, force: true });
  }
  if (tree.agentFields) setAgentFields(join(dest, "agents"), tree.agentFields);
  if (tree.skillFields) setSkillFields(join(dest, "skills"), tree.skillFields);
  if (tree.swaps) swapText(dest, tree.swaps);
  if (tree.afterBuild) await tree.afterBuild(dest, { version });
}

const stamp = (path, edit) => {
  const json = JSON.parse(readFileSync(join(ROOT, path), "utf8"));
  edit(json);
  writeFileSync(join(ROOT, path), `${JSON.stringify(json, null, 2)}\n`);
};
stamp("package.json", (pkg) => (pkg.version = version));
for (const marketplace of [".claude-plugin/marketplace.json", ".omp-plugin/marketplace.json"]) {
  stamp(marketplace, ({ plugins }) => plugins.forEach((plugin) => (plugin.version = version)));
}
console.log(`harness trees built for pstack ${version}`);
