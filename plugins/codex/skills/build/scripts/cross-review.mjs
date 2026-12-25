#!/usr/bin/env node
// A second review from the other agent: a different model can catch what the first one missed. /build uses it when
// docs/guardrails.md or the user asks for it.
//
//   node scripts/cross-review.mjs claude|codex --base <commit> < brief.md
//
// The brief is the one the reviewer subagent gets: goal, spec, checks and their results, focus areas. Prints the review.
// The agent gets a throwaway copy of the project, so nothing it does there can change yours. The copy has your
// uncommitted work, but no ignored files and no uncommitted changes to .env files.
// It sends the change to that agent's company, and uses that account's quota.
// Exits 1 with "No second review." and the reason when there wasn't one; never report that as a review.
import { spawn, spawnSync } from "node:child_process";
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

// Without the GIT_ variables that a Git hook sets: they would point these commands, and the agent, at your project.
const env = Object.fromEntries(
  Object.entries(process.env).filter(([k]) => !/^GIT_(?!CONFIG_GLOBAL|CONFIG_SYSTEM)/.test(k)),
);
env.GIT_LFS_SKIP_SMUDGE = "1"; // the copy keeps large files as pointers
delete env.CLAUDECODE; // claude won't start inside another claude session
const run = (cmd, cmdArgs, options) =>
  spawnSync(cmd, cmdArgs, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024, env, ...options });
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
// The project's own, or the copy next to this script when it comes from a plugin.
const reviewer = [
  path.join(project, ".claude/agents/reviewer.md"),
  path.join(import.meta.dirname, "../references/reviewer.md"),
].find((f) => fs.existsSync(f));
if (!reviewer) stop("The reviewer's instructions (.claude/agents/reviewer.md) are missing.");
const instructions = fs
  .readFileSync(reviewer, "utf8")
  .replace(/^---\n[\s\S]*?\n---\n/, "")
  .trim();
const brief = fs.readFileSync(0, "utf8").trim();
if (!brief) stop("The brief is empty: pass the goal and the check results on stdin.");
const version = run(agent, ["--version"]);
if (version.status !== 0) stop(`${agent} isn't installed, or doesn't start.`);

// --- the copy ---
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "cross-review-"));
let child;
const kill = () => {
  try {
    process.kill(-child.pid, "SIGKILL"); // the agent and whatever it started
  } catch {} // not started, or ended already
};
process.on("exit", () => {
  kill();
  fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
});
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => stop("It was stopped."));
const copy = path.join(temp, path.basename(project));
git(project, "clone", "--quiet", "--no-hardlinks", "--no-checkout", project, copy);
git(copy, "remote", "remove", "origin");
git(copy, "read-tree", "HEAD");
// Start from the last commit. Add what Git says has changed since, not the files themselves: those can differ from
// what's stored without being a change (line endings, filters, submodules, sparse checkouts).
const list = (...a) =>
  git(project, ...a, "-z")
    .split("\0")
    .filter(Boolean);
const secret = (f) => /^\.env(\.|$)/.test(path.basename(f)) && !f.endsWith(".example");
// The options undo settings that would make a patch Git can't read back.
const DIFF = ["diff", "--no-color", "--no-ext-diff", "--no-textconv", "--no-renames", "--no-relative"].concat(
  "--src-prefix=a/",
  "--dst-prefix=b/",
  "--submodule=short",
  "--unified=3",
);
const patch = path.join(temp, "uncommitted.patch");
const secrets = list("diff", "--name-only", "--no-renames", "HEAD").filter(secret);
git(
  project,
  ...DIFF,
  "--binary",
  `--output=${patch}`,
  "HEAD",
  "--",
  ".",
  ...secrets.map((f) => `:(exclude,literal)${f}`),
);
// In the index first, then the files: a rename that only changes capitals fails the other way round on macOS.
if (fs.statSync(patch).size) git(copy, "apply", "--cached", "--whitespace=nowarn", patch);
git(copy, "checkout", "--quiet", "--", ".");
for (const f of list("ls-files", "--others", "--exclude-standard").filter(
  (f) => !secret(f) && !f.endsWith("/"),
)) {
  const [from, to] = [path.join(project, f), path.join(copy, f)];
  fs.mkdirSync(path.dirname(to), { recursive: true });
  if (fs.lstatSync(from).isSymbolicLink()) fs.symlinkSync(fs.readlinkSync(from), to);
  else fs.copyFileSync(from, to);
}
git(copy, "add", "--all"); // so the diff shows new files too
// The change goes in files, so the agent needs no shell to see it.
const notes = path.join(copy, ".second-review");
fs.mkdirSync(notes);
git(copy, ...DIFF, "--cached", "--unified=10", `--output=${path.join(notes, "change.diff")}`, commit);
if (!fs.statSync(path.join(notes, "change.diff")).size) stop(`nothing changed since ${base}.`);
fs.writeFileSync(
  path.join(notes, "commits.txt"),
  git(copy, "log", "--stat", "--no-color", `${commit}..HEAD`),
);

// --- the review ---
const prompt = `${instructions}

You are the second reviewer, and you can only read. You can't run the checks or the app here, so go by the results in the brief and list what you couldn't verify. Don't start a skill or another agent. Start your reply with "Verdict: ship" or "Verdict: fix first".

Base commit: ${commit}. The whole change is in .second-review/change.diff, and its commits in .second-review/commits.txt. Read those instead of running git; the project's files around them are as they are after the change.

Brief:

${brief}
`;
const replyFile = path.join(temp, "reply.md");
const command =
  agent === "codex"
    ? ["exec", "-s", "read-only", "--ephemeral", "--ignore-user-config", "-o", replyFile, "-"]
    : // Restricted: no settings files, so nothing you or the project pre-approved, and no reading outside the copy.
      ["-p", "--restricted", "--strict-mcp-config", "--no-session-persistence"]
        .concat("--tools", "Read,Grep,Glob")
        .concat("--allowedTools", "Read", "Grep", "Glob");
// In a process group of its own, which kill() stops.
child = spawn(agent, command, { cwd: copy, env, detached: true });
setTimeout(() => stop(`${agent} took longer than ${MINUTES} minutes.`), MINUTES * 60_000).unref();
let stdout = "";
let stderr = "";
child.stdout.setEncoding("utf8").on("data", (text) => (stdout += text));
child.stderr.setEncoding("utf8").on("data", (text) => (stderr += text));
child.stdin.on("error", () => {}); // it stopped before reading everything; its exit code says why
child.stdin.end(prompt);
const status = await new Promise((resolve) => child.on("close", resolve));
const reply = (
  agent === "codex" && fs.existsSync(replyFile) ? fs.readFileSync(replyFile, "utf8") : stdout
).trim();
if (status !== 0) stop(`${agent} stopped with an error:\n${(stderr || reply).trim().slice(-1500)}`);
// It has to start a line and make a choice: "I can't give a verdict" and "Verdict: ship or fix first" don't count.
if (
  !/^[^a-z\n]*(final |overall )?verdict\b[^a-z0-9]*(ship|fix[ -]first)\b(?![ \t*_`"']*(\/|or\b))/im.test(
    reply,
  )
)
  stop(`${agent} gave no verdict. It said:\n${reply}`);
console.log(
  `Second review, by ${agent} (${version.stdout.trim()}), of everything since ${base}:\n\n${reply}`,
);
