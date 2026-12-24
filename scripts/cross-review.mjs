#!/usr/bin/env node
// A second review from the other agent: a different model can catch what the first one missed. /build uses it when
// docs/guardrails.md or the user asks for it.
//
//   node scripts/cross-review.mjs claude|codex --base <commit> < brief.md
//
// The brief is the one the reviewer subagent gets: goal, spec, checks and their results, focus areas. Prints the review.
// The agent gets a throwaway copy of the project, so nothing it does there can change yours. The copy has your
// uncommitted work, but no ignored files and no uncommitted .env files.
// It sends the change to that agent's company, and uses that account's quota.
// Exits 1 with "No second review." and the reason when there wasn't one; never report that as a review.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const agent = args[0];
const base = args.includes("--base") ? args[args.indexOf("--base") + 1] : undefined;
if (!["claude", "codex"].includes(agent) || !base) {
  console.error("Usage: node scripts/cross-review.mjs claude|codex --base <commit> < brief.md");
  process.exit(2);
}
const stop = (why) => {
  console.error(`No second review. ${why}`);
  process.exit(1);
};
process.on("uncaughtException", (e) => stop(e.message));
const MINUTES = Number(process.env.CROSS_REVIEW_MINUTES ?? 8); // under the 10 an agent's shell allows a command
if (!(MINUTES > 0)) stop("CROSS_REVIEW_MINUTES must be a number of minutes.");

const run = (cmd, cmdArgs, options) =>
  spawnSync(cmd, cmdArgs, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, ...options });
const git = (cwd, ...a) => {
  const r = run("git", a, { cwd });
  if (r.status !== 0) stop(`git ${a[0]} failed: ${r.stderr.trim()}`);
  return r.stdout;
};

const top = run("git", ["rev-parse", "--show-toplevel"]);
if (top.status !== 0) stop("This folder isn't a git repository.");
const project = top.stdout.trim();
const commit = run("git", ["rev-parse", "--verify", "--quiet", `${base}^{commit}`]).stdout.trim();
if (!commit) stop(`${base} isn't a commit here.`);
const instructions = fs
  .readFileSync(path.join(project, ".claude/agents/reviewer.md"), "utf8")
  .replace(/^---\n[\s\S]*?\n---\n/, "")
  .trim();
const brief = fs.readFileSync(0, "utf8").trim();
if (!brief) stop("The brief is empty: pass the goal and the check results on stdin.");
const version = run(agent, ["--version"]);
if (version.status !== 0) stop(`${agent} isn't installed, or doesn't start.`);

// --- the copy ---
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "cross-review-"));
process.on("exit", () => fs.rmSync(temp, { recursive: true, force: true }));
const copy = path.join(temp, path.basename(project));
git(project, "clone", "--quiet", "--no-hardlinks", "--no-checkout", project, copy);
git(copy, "remote", "remove", "origin");
git(copy, "reset", "--quiet");
const list = (...a) =>
  git(project, "ls-files", "-z", ...a)
    .split("\0")
    .filter(Boolean);
const secret = (f) => /^\.env(\.|$)/.test(path.basename(f)) && !f.endsWith(".example");
for (const f of [...list(), ...list("--others", "--exclude-standard").filter((f) => !secret(f))]) {
  const from = path.join(project, f);
  const stat = fs.lstatSync(from, { throwIfNoEntry: false });
  if (!stat || stat.isDirectory()) continue; // deleted, or another repository inside this one
  fs.mkdirSync(path.dirname(path.join(copy, f)), { recursive: true });
  fs.cpSync(from, path.join(copy, f), { verbatimSymlinks: true });
}
git(copy, "add", "--all"); // so `git diff` shows new files too
if (!git(copy, "diff", "--name-only", commit)) stop(`nothing changed since ${base}.`);

// --- the review ---
const prompt = `${instructions}

You are the second reviewer, and you can only read. You can't run the checks or the app here, so go by the results in the brief and list what you couldn't verify. Don't start a skill or another agent. Start your reply with "Verdict: ship" or "Verdict: fix first".

Base commit: ${commit}. See the change with \`git diff ${commit}\`, not with \`...HEAD\`: some of it may not be committed yet.

Brief:

${brief}
`;
const replyFile = path.join(temp, "reply.md");
const READ = ["Read", "Grep", "Glob", ...["diff", "log", "show", "status"].map((c) => `Bash(git ${c}:*)`)];
const command =
  agent === "codex"
    ? ["exec", "-s", "read-only", "--ephemeral", "--ignore-user-config", "-o", replyFile, "-"]
    : // Restricted: no settings files, so nothing you or the project pre-approved, and no reading outside the copy.
      ["-p", "--restricted", "--strict-mcp-config", "--no-session-persistence"]
        .concat("--tools", "Read,Grep,Glob,Bash")
        .concat("--allowedTools", READ);
const env = { ...process.env };
delete env.CLAUDECODE; // claude won't start inside another claude session
const r = run(agent, command, {
  cwd: copy,
  input: prompt,
  env,
  timeout: MINUTES * 60_000,
  killSignal: "SIGKILL",
});
if (r.error?.code === "ETIMEDOUT") stop(`${agent} took longer than ${MINUTES} minutes.`);
const reply = (
  agent === "codex" && fs.existsSync(replyFile) ? fs.readFileSync(replyFile, "utf8") : r.stdout
).trim();
if (r.status !== 0) stop(`${agent} stopped with an error:\n${(r.stderr || reply).trim().slice(-1500)}`);
// "I can't give a verdict" isn't one, and neither is the "ship / fix first" from the instructions.
if (!/\bverdict\b[^a-z0-9]*(ship|fix first)\b(?!\W*\/)/i.test(reply))
  stop(`${agent} gave no verdict. It said:\n${reply.slice(-1500)}`);
console.log(
  `Second review, by ${agent} (${version.stdout.trim()}), of everything since ${base}:\n\n${reply}`,
);
