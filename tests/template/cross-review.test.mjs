// Tests for scripts/cross-review.mjs, with stand-ins for the two agents. Run: node --test tests/template/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SCRIPT = path.resolve(import.meta.dirname, "../../scripts/cross-review.mjs");
const REVIEW = "- **Verdict:** fix first\n- **Findings:** blocker, last.mjs:3";

// Like the real ones (claude 2.1.354 and codex-cli 0.180.0, seen 2026-12-24): both take the prompt on stdin; claude
// prints its reply, codex writes it to the file after -o and prints progress.
const STAND_IN = `#!/usr/bin/env node
const fs = require("fs");
const args = process.argv.slice(2);
if (args[0] === "--version") { console.log("stand-in 1.0"); process.exit(0); }
fs.writeFileSync(process.env.SEEN, JSON.stringify({ args, prompt: fs.readFileSync(0, "utf8"), nested: process.env.CLAUDECODE ?? null }));
if (process.env.EDITS) fs.appendFileSync(process.env.EDITS, "// changed\\n");
if (process.env.COMMITS) require("child_process").execSync("git commit -qam sneaky");
if (process.env.HANGS) setTimeout(() => {}, 60000);
else {
  const reply = process.env.REPLY;
  const out = args.indexOf("-o");
  if (out >= 0) { console.log("progress"); fs.writeFileSync(args[out + 1], reply); }
  else console.log(reply);
  process.exitCode = Number(process.env.CODE ?? 0);
}
`;

function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cross-review-"));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const app = path.join(dir, "app");
  const git = (...a) => execFileSync("git", a, { cwd: app, encoding: "utf8" }).trim();
  fs.mkdirSync(path.join(app, ".claude/agents"), { recursive: true });
  fs.writeFileSync(
    path.join(app, ".claude/agents/reviewer.md"),
    "---\nname: reviewer\n---\n\nYou are a strict reviewer.\n",
  );
  git("init", "-q");
  git("config", "user.name", "t");
  git("config", "user.email", "t@example.com");
  git("add", "-A");
  git("commit", "-qm", "base");
  const base = git("rev-parse", "HEAD");
  fs.writeFileSync(path.join(app, "last.mjs"), "export const last = 1;\n");
  git("add", "-A");
  git("commit", "-qm", "change");
  const bin = path.join(dir, "bin");
  fs.mkdirSync(bin);
  for (const name of ["claude", "codex"]) fs.writeFileSync(path.join(bin, name), STAND_IN, { mode: 0o755 });
  const seen = path.join(dir, "seen.json");
  const review = (args, { brief = "Goal: the last item. Checks: 12 pass.", ...env } = {}) => {
    const r = spawnSync(process.execPath, [SCRIPT, ...args], {
      cwd: app,
      input: brief,
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        SEEN: seen,
        REPLY: REVIEW,
        CLAUDECODE: "1",
        ...env,
      },
    });
    return { ...r, seen: fs.existsSync(seen) ? JSON.parse(fs.readFileSync(seen, "utf8")) : null };
  };
  return { app, base, bin, git, review };
}

for (const agent of ["claude", "codex"])
  test(`${agent}: gets the reviewer's instructions, the base and the brief, and its review is printed`, (t) => {
    const { base, review } = setup(t);
    const r = review([agent, "--base", base]);
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stdout.includes(REVIEW));
    assert.match(r.stdout, new RegExp(`^Second review, by ${agent} \\(stand-in 1\\.0\\)`));
    assert.ok(!r.stdout.includes("progress"));
    for (const part of ["You are a strict reviewer.", base, "Goal: the last item. Checks: 12 pass."])
      assert.ok(r.seen.prompt.includes(part), part);
    assert.ok(!r.seen.prompt.includes("name: reviewer"), "without the frontmatter");
    assert.equal(r.seen.nested, null, "claude refuses to start inside a claude session otherwise");
  });

test("neither can edit: codex gets a read-only sandbox, claude no editing tools", (t) => {
  const { base, review } = setup(t);
  const codex = review(["codex", "--base", base]).seen.args;
  assert.equal(codex[codex.indexOf("-s") + 1], "read-only");
  const claude = review(["claude", "--base", base]).seen.args;
  const banned = claude.slice(claude.indexOf("--disallowedTools") + 1);
  for (const tool of ["Edit", "Write", "NotebookEdit", "Bash(git add:*)", "Bash(git commit:*)"])
    assert.ok(banned.includes(tool), tool);
  // The project's own settings allow git add and commit, so those have to be taken away, not just left out.
  const allowed = claude.slice(claude.indexOf("--allowedTools") + 1, claude.indexOf("--disallowedTools"));
  assert.deepEqual(
    allowed.filter((a) => !/^(Read|Grep|Glob|Bash\(git (diff|log|show|status):\*\))$/.test(a)),
    [],
  );
  assert.ok(!claude.some((a) => /dangerously|bypass/.test(a)), claude.join(" "));
});

// Each of these must not look like a review that happened.
const no = (r, why) => {
  assert.equal(r.status, 1, r.stdout);
  assert.match(r.stderr, why);
  assert.match(r.stderr, /No second review\./);
  assert.equal(r.stdout, "");
};
test("says plainly when there was no review", (t) => {
  const { app, base, bin, git, review } = setup(t);
  no(review(["codex", "--base", "nonsense"]), /nonsense isn't a commit/);
  no(review(["codex", "--base", "HEAD"]), /nothing changed since/);
  no(review(["codex", "--base", base], { brief: " \n" }), /brief is empty/);
  no(review(["codex", "--base", base], { CODE: "1" }), /codex stopped with an error/);
  no(review(["claude", "--base", base], { REPLY: "I can't log in." }), /no verdict[\s\S]*I can't log in\./);
  no(
    review(["codex", "--base", base], { HANGS: "1", CROSS_REVIEW_MINUTES: "0.01" }),
    /codex took longer than/,
  );
  no(review(["codex", "--base", base], { EDITS: "last.mjs" }), /changed your files[\s\S]*last\.mjs/);
  git("checkout", "-q", "--", "last.mjs");
  fs.rmSync(path.join(bin, "codex"));
  no(
    review(["codex", "--base", base], { PATH: `${bin}:${path.dirname(process.execPath)}:/usr/bin:/bin` }),
    /codex isn't installed/,
  );
  assert.equal(git("status", "--porcelain"), "", `${app} is as it was`);
});

// Changes that `git status` alone doesn't show.
test("notices a commit, and an edit to a file that already had changes or isn't tracked", (t) => {
  const { app, base, git, review } = setup(t);
  no(review(["codex", "--base", base], { EDITS: "last.mjs", COMMITS: "1" }), /changed your files/);
  assert.equal(git("log", "-1", "--format=%s"), "sneaky");
  fs.appendFileSync(path.join(app, "last.mjs"), "// mine\n");
  no(review(["codex", "--base", base], { EDITS: "last.mjs" }), /changed your files/);
  fs.writeFileSync(path.join(app, "new.mjs"), "// mine\n");
  no(review(["codex", "--base", base], { EDITS: "new.mjs" }), /changed your files/);
  assert.equal(review(["codex", "--base", base]).status, 0, "my own changes are no problem");
});

test("reviews work that isn't committed yet too", (t) => {
  const { app, review } = setup(t);
  fs.appendFileSync(path.join(app, "last.mjs"), "// more\n");
  assert.equal(review(["codex", "--base", "HEAD"]).status, 0);
  fs.rmSync(path.join(app, "last.mjs"));
  execFileSync("git", ["checkout", "-q", "--", "last.mjs"], { cwd: app });
  fs.writeFileSync(path.join(app, "new.mjs"), "// a new file only\n");
  assert.equal(review(["codex", "--base", "HEAD"]).status, 0);
});

test("needs an agent it knows and a base", (t) => {
  const { base, review } = setup(t);
  for (const args of [[], ["gemini", "--base", base], ["codex"]]) {
    const r = review(args);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /Usage:/);
  }
});
