#!/usr/bin/env node
// Prepares a fresh checkout of this app's template repo, so /retro can turn template fixes into a pull request.
// It never pushes: /retro commits there, shows the diff, and asks before `git push` (git-guard asks too).
//
//   node scripts/template-pr.mjs prepare [--app .]
//
// Prints JSON. Success:  {"ok":true,"repo":"owner/name","dir":"/tmp/…","branch":"retro/<app>-<date>","base":"main"}
// Failure:  {"ok":false,"reason":"<code>","message":"…"}, exit 1. Reasons, each meaning "keep the notes file instead":
//   no-template-line  AGENTS.md (or CLAUDE.md) has no "Template: <url> vX.Y.Z" line
//   not-github        the template isn't a github.com repository
//   no-gh             the GitHub CLI isn't installed or isn't signed in
//   no-push-access    the signed-in account can't push to the template (someone else's template)
//   clone-failed      the clone or branch setup failed
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const APP = path.resolve(args.includes("--app") ? args[args.indexOf("--app") + 1] : ".");
const GH = process.env.TEMPLATE_PR_GH || "gh"; // tests point this at a fake

const done = (out, code = 0) => {
  console.log(JSON.stringify(out));
  process.exit(code);
};
const fail = (reason, message) => done({ ok: false, reason, message }, 1);
const run = (cmd, a, opts = {}) =>
  execFileSync(cmd, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], ...opts }).trim();

if (args[0] !== "prepare") {
  console.error("usage: node scripts/template-pr.mjs prepare [--app <dir>]");
  process.exit(2);
}

// 1. Which template? The Template line /bootstrap-project wrote (AGENTS.md first, for apps that have one).
const line = ["AGENTS.md", "CLAUDE.md"]
  .map((f) => path.join(APP, f))
  .filter((f) => fs.existsSync(f))
  .map((f) => /Template:\s*(\S+)\s+v\d+\.\d+\.\d+/.exec(fs.readFileSync(f, "utf8")))
  .find(Boolean);
if (!line)
  fail("no-template-line", "AGENTS.md has no 'Template: <url> vX.Y.Z' line, so the template is unknown.");
const gh = /^(?:https:\/\/github\.com\/|git@github\.com:)([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(line[1]);
if (!gh) fail("not-github", `The template (${line[1]}) isn't a github.com repository.`);
const repo = `${gh[1]}/${gh[2]}`;

// 2. Can this account open a PR there? Only the template's owner (or a collaborator) should get a branch pushed.
try {
  run(GH, ["auth", "status"]);
} catch {
  fail("no-gh", "The GitHub CLI isn't installed or isn't signed in (brew install gh && gh auth login).");
}
let canPush = "false";
try {
  canPush = run(GH, ["api", `repos/${repo}`, "--jq", ".permissions.push"]);
} catch {
  fail("no-push-access", `Couldn't read ${repo} with your GitHub account.`);
}
if (canPush !== "true") fail("no-push-access", `Your GitHub account can't push to ${repo}.`);

// 3. A fresh clone in a temp folder: the maintainer's own checkout of the template is never touched.
const app = path
  .basename(run("git", ["-C", APP, "rev-parse", "--show-toplevel"]))
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-|-$/g, "");
const date = new Date().toISOString().slice(0, 10);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), `template-pr-${app}-`));
try {
  run(GH, ["repo", "clone", repo, dir, "--", "--depth", "50"]);
  const base = run("git", ["-C", dir, "rev-parse", "--abbrev-ref", "HEAD"]);
  // retro/<app>-<date>, or -2, -3… if that branch already exists on the remote
  const taken = new Set(
    run("git", ["-C", dir, "ls-remote", "--heads", "origin", `retro/${app}-${date}*`])
      .split("\n")
      .filter(Boolean)
      .map((l) => l.split("refs/heads/")[1]),
  );
  let branch = `retro/${app}-${date}`;
  for (let n = 2; taken.has(branch); n++) branch = `retro/${app}-${date}-${n}`;
  run("git", ["-C", dir, "switch", "-q", "-c", branch]);
  done({ ok: true, repo, dir, branch, base });
} catch (e) {
  fs.rmSync(dir, { recursive: true, force: true });
  fail(
    "clone-failed",
    `Couldn't clone ${repo}: ${(e.stderr || e.message || "").toString().trim().split("\n").pop()}`,
  );
}
