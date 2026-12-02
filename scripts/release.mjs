#!/usr/bin/env node
// Tag HEAD and publish its GitHub release when it ships something the last release does not.
// The first release of an upstream version is v<version>. A later one on the same version is v<version>+agy<n>.
// The notes list this repository's changes since the last release, then each sync's upstream changes.
// Usage: node scripts/release.mjs [--dry-run]

import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dirname, "..");
const DRY_RUN = process.argv.includes("--dry-run");
// What the agents install. A change anywhere else, such as CI or this repository's README, is not a release.
const SHIPPED = ["harness", ".claude-plugin", ".omp-plugin", "package.json", "scripts/install-antigravity.mjs", "scripts/install-opencode.mjs"];
const SYNC = "chore(sync): ";

const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();
const gh = (...args) => execFileSync("gh", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const lines = (text) => text.split("\n").filter(Boolean);
const succeeds = (run) => {
  try {
    run();
    return true;
  } catch (error) {
    if (error.status === 1) return false;
    throw error;
  }
};

function lastTag(rev) {
  try {
    return git("describe", "--tags", "--abbrev=0", "--match", "v*", rev);
  } catch {
    return null;
  }
}

function nextTag(version) {
  const base = `v${version}`;
  if (!git("tag", "--list", base)) return base;
  const prefix = `${base}+agy`;
  const revisions = lines(git("tag", "--list", `${prefix}*`))
    .map((tag) => tag.slice(prefix.length))
    .filter((revision) => /^[1-9]\d*$/.test(revision))
    .map(Number);
  return `${prefix}${Math.max(0, ...revisions) + 1}`;
}

function repository() {
  if (process.env.GITHUB_REPOSITORY) return process.env.GITHUB_REPOSITORY;
  return git("remote", "get-url", "origin").replace(/^.*github\.com[:/]/, "").replace(/\.git$/, "");
}

function notes(previous, tag) {
  const own = [];
  const upstream = [];
  for (const sha of lines(git("rev-list", "--first-parent", previous ? `${previous}..HEAD` : "HEAD"))) {
    const [subject, ...body] = git("log", "-1", "--format=%B", sha).split("\n");
    const pull = subject.match(/^Merge pull request #(\d+) from /);
    if (subject.startsWith(SYNC)) {
      const synced = body.filter((line) => !line.startsWith("Synced from ")).join("\n").trim();
      upstream.push(`### ${subject.slice(SYNC.length)}\n\n${synced}`);
    } else if (pull) own.push(`- ${body.find((line) => line.trim()) ?? subject} (#${pull[1]})`);
    else if (/\(#\d+\)$/.test(subject)) own.push(`- ${subject}`);
    else own.push(`- ${subject} (${sha.slice(0, 7)})`);
  }
  const sections = [];
  if (own.length > 0) sections.push(`## pstack-agy\n\n${own.join("\n")}`);
  if (upstream.length > 0) sections.push(`## Upstream pstack\n\n${upstream.join("\n\n")}`);
  if (previous) {
    const compare = `https://github.com/${repository()}/compare/${encodeURIComponent(previous)}...${encodeURIComponent(tag)}`;
    sections.push(`All changes since ${previous}: ${compare}`);
  }
  return `${sections.join("\n\n")}\n`;
}

const { version } = JSON.parse(readFileSync(join(ROOT, "upstream", "UPSTREAM.json"), "utf8"));
// A tag on HEAD without a release means an earlier run stopped between the two. Finish that release.
let tag = lines(git("tag", "--points-at", "HEAD", "--list", "v*"))[0];
const previous = lastTag(tag ? "HEAD^" : "HEAD");
if (!tag) {
  if (previous && succeeds(() => git("diff", "--quiet", previous, "HEAD", "--", ...SHIPPED))) {
    console.log(`Nothing that the agents install changed since ${previous}.`);
    process.exit(0);
  }
  tag = nextTag(version);
}
if (!DRY_RUN && succeeds(() => gh("release", "view", tag, "--json", "tagName"))) {
  console.log(`${tag} is already released.`);
  process.exit(0);
}

const title = `pstack ${tag.slice(1)}`;
const body = notes(previous, tag);
console.log(`${title}\n\n${body}`);
if (DRY_RUN) process.exit(0);
if (!git("tag", "--list", tag)) git("tag", tag);
git("push", "origin", `refs/tags/${tag}`);
// Semver ranks v<version>+agy<n> equal to v<version>, so GitHub's own pick of the latest release could be either.
gh("release", "create", tag, "--verify-tag", "--latest", "--title", title, "--notes", body);
console.log(`released ${tag}`);
