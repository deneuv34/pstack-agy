import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const AGENT_MODES = new Set(["subagent", "primary", "all"]);
const SKILL_KEYS = new Set(["name", "description", "disable-model-invocation"]);
const AGENT_KEYS = new Set(["name", "description", "mode"]);
const compareNames = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

function foldLines(lines) {
  let out = "";
  let emptyCount = 0;
  let prevIndented = false;

  for (const line of lines) {
    if (line === "") {
      emptyCount++;
      continue;
    }
    const indented = /^[ \t]/.test(line);
    if (out.length === 0) {
      out = "\n".repeat(emptyCount) + line;
    } else if (emptyCount > 0) {
      out += (prevIndented || indented ? "\n".repeat(emptyCount + 1) : "\n".repeat(emptyCount)) + line;
    } else {
      out += (prevIndented || indented ? "\n" : " ") + line;
    }
    emptyCount = 0;
    prevIndented = indented;
  }

  return out;
}

function decodeBlockScalar(style, chomp, lines) {
  const nonEmpty = lines.filter((line) => /\S/.test(line));
  if (nonEmpty.length === 0) {
    return chomp === "+" ? "\n".repeat(lines.length) : "";
  }

  const indent = Math.min(...nonEmpty.map((line) => line.match(/^ */)[0].length));
  const stripped = lines.map((line) => (line.trim().length === 0 ? "" : line.slice(indent)));

  let end = stripped.length;
  while (end > 0 && stripped[end - 1] === "") end--;
  const trailingEmpty = stripped.length - end;
  const contentLines = stripped.slice(0, end);

  const content = style === "|" ? contentLines.join("\n") : foldLines(contentLines);
  if (chomp === "-") return content;
  if (chomp === "+") return content + "\n".repeat(trailingEmpty + 1);
  return `${content}\n`;
}

function decodeScalar(firstLine, continuationLines, key, file) {
  const trimmedFirst = firstLine.trim();
  const block = trimmedFirst.match(/^([>|])([+-])?(?:[ \t]+#.*)?$/);
  if (block) {
    return decodeBlockScalar(block[1], block[2] ?? "", continuationLines);
  }

  let end = continuationLines.length;
  while (end > 0 && continuationLines[end - 1].trim() === "") end--;
  const lines = [];
  if (trimmedFirst !== "") lines.push(trimmedFirst);
  for (let i = 0; i < end; i++) {
    lines.push(continuationLines[i].trim());
  }

  const folded = foldLines(lines);
  if (folded.startsWith('"')) {
    if (!folded.endsWith('"') || folded.length < 2) {
      throw new Error(`${file}: unterminated double-quoted scalar for ${key}`);
    }
    try {
      return JSON.parse(folded.replaceAll("\n", "\\n"));
    } catch (error) {
      throw new Error(`${file}: invalid double-quoted scalar for ${key}: ${error.message}`);
    }
  }
  if (folded.startsWith("'")) {
    if (!folded.endsWith("'") || folded.length < 2) {
      throw new Error(`${file}: unterminated single-quoted scalar for ${key}`);
    }
    return folded.slice(1, -1).replaceAll("''", "'");
  }
  return folded;
}

function parseMarkdown(text, file, allowedKeys) {
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) throw new Error(`${file}: missing YAML frontmatter`);

  const entries = [];
  let current = null;
  for (const line of match[1].split(/\r?\n/)) {
    if (line === "" || /^[ \t]/.test(line) || /^-(?:[ \t]|$)/.test(line)) {
      if (current) current.lines.push(line);
      continue;
    }
    if (line.startsWith("#")) {
      current = null;
      continue;
    }
    const kv = line.match(/^([^:\s]+):(?:[ \t]+(.*)|[ \t]*)$/);
    if (!kv) throw new Error(`${file}: invalid frontmatter line: ${line}`);
    current = { key: kv[1], value: kv[2] ?? "", lines: [] };
    entries.push(current);
  }

  const fields = Object.create(null);
  for (const { key, value, lines } of entries) {
    if (!allowedKeys.has(key)) continue;
    fields[key] = decodeScalar(value, lines, key, file);
  }

  return { fields, body: text.slice(match[0].length) };
}

function parseBoolean(value, key, file) {
  const normalized = value.trim().toLowerCase();
  if (normalized === "true") return true;
  if (normalized === "false") return false;
  throw new Error(`${file}: invalid boolean for ${key}: ${JSON.stringify(value)}`);
}

async function loadSkills(rootUrl) {
  const skillsDir = new URL("./skills/", rootUrl);
  const entries = (await readdir(skillsDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .sort((a, b) => compareNames(a.name, b.name));

  const loaded = await Promise.all(
    entries.map(async (entry) => {
      const fileUrl = new URL(`${encodeURIComponent(entry.name)}/SKILL.md`, skillsDir);
      let text;
      try {
        text = await readFile(fileUrl, "utf8");
      } catch (error) {
        if (error?.code === "ENOENT") return null;
        throw error;
      }
      const file = fileURLToPath(fileUrl);
      const { fields, body } = parseMarkdown(text, file, SKILL_KEYS);
      const id = entry.name;
      const skill = {
        id,
        name: fields.name ?? id,
      };
      if (fields.description !== undefined) skill.description = fields.description;
      if (
        fields["disable-model-invocation"] !== undefined &&
        parseBoolean(fields["disable-model-invocation"], "disable-model-invocation", file)
      ) {
        skill.autoinvoke = false;
      }
      skill.path = file;
      skill.content = body;
      return skill;
    }),
  );

  return loaded.filter(Boolean);
}

async function loadAgents(rootUrl) {
  const agentsDir = new URL("./agents/", rootUrl);
  const entries = (await readdir(agentsDir, { withFileTypes: true }))
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md"))
    .sort((a, b) => compareNames(a.name, b.name));

  return Promise.all(
    entries.map(async (entry) => {
      const fileUrl = new URL(encodeURIComponent(entry.name), agentsDir);
      const file = fileURLToPath(fileUrl);
      const { fields, body } = parseMarkdown(await readFile(fileUrl, "utf8"), file, AGENT_KEYS);
      const id = fields.name ?? entry.name.slice(0, -3);
      const mode = fields.mode ?? "subagent";
      if (!AGENT_MODES.has(mode)) {
        throw new Error(`${file}: invalid agent mode ${JSON.stringify(mode)}`);
      }
      return {
        id,
        name: fields.name ?? id,
        description: fields.description,
        mode,
        system: body.trim(),
      };
    }),
  );
}

export default {
  id: "pstack",
  async setup(ctx) {
    const rootUrl = new URL("./", import.meta.url);
    const [skills, agents] = await Promise.all([loadSkills(rootUrl), loadAgents(rootUrl)]);

    await ctx.skill.transform((editor) => {
      for (const skill of skills) {
        if (!editor.get(skill.id)) editor.add(skill);
      }
    });

    await ctx.agent.transform((editor) => {
      for (const agent of agents) {
        if (editor.get(agent.id)) continue;
        editor.update(agent.id, (item) => {
          item.name = agent.name;
          if (agent.description !== undefined) item.description = agent.description;
          item.mode = agent.mode;
          item.system = agent.system;
        });
      }
    });
  },
};
