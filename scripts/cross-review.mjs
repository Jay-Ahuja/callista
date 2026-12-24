#!/usr/bin/env node
// A second review from the other agent: a different model can catch what the first one missed. /build uses it when
// docs/guardrails.md or the user asks for it. The agent can read the project but not change it.
//
//   node scripts/cross-review.mjs claude|codex --base <commit> < brief.md
//
// The brief is the one the reviewer subagent gets: goal, spec, checks and their results, focus areas. Prints the review.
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
const MINUTES = Number(process.env.CROSS_REVIEW_MINUTES ?? 10);
const stop = (why) => {
  console.error(`No second review. ${why}`);
  process.exit(1);
};
const git = (...a) => spawnSync("git", a, { encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });

if (git("rev-parse", "--verify", "--quiet", `${base}^{commit}`).status !== 0)
  stop(`${base} isn't a commit here.`);
const untracked = () =>
  git("ls-files", "--others", "--exclude-standard", "-z").stdout.split("\0").filter(Boolean);
const state = () =>
  [
    ["rev-parse", "HEAD"],
    ["status", "--porcelain"],
    ["diff", "HEAD"],
    ["hash-object", "--", ...untracked()],
  ]
    .map((a) => git(...a).stdout)
    .join("\n");
const before = state();
if (!git("diff", base).stdout && !untracked().length) stop(`nothing changed since ${base}.`);
const brief = fs.readFileSync(0, "utf8").trim();
if (!brief) stop("The brief is empty: pass the goal and the check results on stdin.");
const version = spawnSync(agent, ["--version"], { encoding: "utf8" });
if (version.status !== 0) stop(`${agent} isn't installed, or doesn't start.`);

const instructions = fs
  .readFileSync(".claude/agents/reviewer.md", "utf8")
  .replace(/^---\n[\s\S]*?\n---\n/, "")
  .trim();
const prompt = `${instructions}

You are the second reviewer, and you can only read. You can't run the checks or the app here, so go by the results in the brief and list what you couldn't verify. Don't start a skill or another agent.

Base commit: ${base}. See the change with \`git diff ${base}\` (it includes work that isn't committed yet) and \`git status\`.

Brief:

${brief}
`;

const replyFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "cross-review-")), "reply.md");
const READ = ["Read", "Grep", "Glob", ...["diff", "log", "show", "status"].map((c) => `Bash(git ${c}:*)`)];
const command =
  agent === "codex"
    ? ["exec", "-s", "read-only", "--ephemeral", "-o", replyFile, "-"]
    : ["-p", "--no-session-persistence", "--strict-mcp-config", "--allowedTools", ...READ].concat(
        "--disallowedTools",
        ...["Edit", "Write", "NotebookEdit", "Agent", "Skill", "Bash(git add:*)", "Bash(git commit:*)"],
      );
const env = { ...process.env };
delete env.CLAUDECODE; // claude won't start inside another claude session
const run = spawnSync(agent, command, {
  input: prompt,
  encoding: "utf8",
  env,
  timeout: MINUTES * 60_000,
  maxBuffer: 256 * 1024 * 1024,
});
const reply = (
  agent === "codex" && fs.existsSync(replyFile) ? fs.readFileSync(replyFile, "utf8") : run.stdout
).trim();
fs.rmSync(path.dirname(replyFile), { recursive: true });

if (state() !== before)
  stop(`${agent} changed your files, which it shouldn't. Look at them:\n${git("status", "--short").stdout}`);
if (run.error?.code === "ETIMEDOUT") stop(`${agent} took longer than ${MINUTES} minutes.`);
if (run.status !== 0) stop(`${agent} stopped with an error:\n${(run.stderr || reply).trim().slice(-1500)}`);
if (!/verdict/i.test(reply)) stop(`${agent} gave no verdict. It said:\n${reply.slice(-1500)}`);
console.log(
  `Second review, by ${agent} (${version.stdout.trim()}), of everything since ${base}:\n\n${reply}`,
);
