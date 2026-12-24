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
fs.writeFileSync(process.env.SEEN, JSON.stringify({ args, prompt: fs.readFileSync(0, "utf8"), nested: process.env.CLAUDECODE ?? null, cwd: process.cwd(),
  files: fs.readdirSync(".").sort(), diff: require("child_process").execSync("git diff " + process.env.BASE, { encoding: "utf8" }) }));
if (process.env.RUNS) require("child_process").execSync(process.env.RUNS, { stdio: "ignore" });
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
  const review = (args, { brief = "Goal: the last item. Checks: 12 pass.", cwd = app, ...env } = {}) => {
    const r = spawnSync(process.execPath, [SCRIPT, ...args], {
      cwd,
      input: brief,
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${bin}:${process.env.PATH}`,
        SEEN: seen,
        BASE: base,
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

test("both are started read-only, without your own settings", (t) => {
  const { base, review } = setup(t);
  const codex = review(["codex", "--base", base]).seen.args;
  assert.equal(codex[codex.indexOf("-s") + 1], "read-only");
  assert.ok(codex.includes("--ignore-user-config"));
  const claude = review(["claude", "--base", base]).seen.args;
  assert.ok(claude.includes("--restricted"));
  assert.equal(claude[claude.indexOf("--tools") + 1], "Read,Grep,Glob,Bash");
  const allowed = claude.slice(claude.indexOf("--allowedTools") + 1);
  assert.ok(allowed.length > 3);
  for (const a of allowed) assert.match(a, /^(Read|Grep|Glob|Bash\(git (diff|log|show|status):\*\))$/);
});

// Everything the first version of this script missed, and more: the agent only ever gets a copy.
test("whatever the reviewer does, your project stays as it was", (t) => {
  const { app, base, git, review } = setup(t);
  fs.writeFileSync(path.join(app, ".gitignore"), "local/\n.env\n");
  fs.mkdirSync(path.join(app, "local"));
  fs.writeFileSync(path.join(app, "local/notes.txt"), "mine\n");
  fs.appendFileSync(path.join(app, "last.mjs"), "// not committed\n");
  const state = () => [
    git("symbolic-ref", "HEAD"),
    git("for-each-ref"),
    git("status", "--porcelain"),
    git("diff", "HEAD"),
    fs.readFileSync(path.join(app, "local/notes.txt"), "utf8"),
  ];
  const before = state();
  const r = review(["claude", "--base", base], {
    RUNS: "echo x >> last.mjs; mkdir -p local; echo x > local/notes.txt; git -c user.name=t -c user.email=t@example.com commit -qam sneaky; git switch -qc sneaky; git branch other",
  });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(state(), before);
  assert.ok(!fs.existsSync(r.seen.cwd), "the copy is deleted");
  assert.notEqual(r.seen.cwd, fs.realpathSync(app));
});

test("the copy has all your work, and no ignored files, .env files or remote", (t) => {
  const { app, base, git, review } = setup(t);
  git("remote", "add", "origin", "https://example.com/x.git");
  fs.writeFileSync(path.join(app, ".gitignore"), "local.txt\n");
  for (const f of ["local.txt", ".env", ".env.example"]) fs.writeFileSync(path.join(app, f), "SECRET=1\n");
  fs.appendFileSync(path.join(app, "last.mjs"), "// not committed\n");
  fs.writeFileSync(path.join(app, "new file.mjs"), "// new\n");
  fs.mkdirSync(path.join(app, "nested"));
  execFileSync("git", ["init", "-q"], { cwd: path.join(app, "nested") });
  fs.writeFileSync(path.join(app, "nested/inner.txt"), "another repository\n");
  fs.writeFileSync(path.join(app, "gone.mjs"), "// deleted\n");
  git("add", "gone.mjs");
  fs.rmSync(path.join(app, "gone.mjs"));
  const { seen, status, stderr } = review(["codex", "--base", base], { RUNS: 'test -z "$(git remote)"' });
  assert.equal(status, 0, stderr);
  assert.deepEqual(seen.files, [".claude", ".env.example", ".git", ".gitignore", "last.mjs", "new file.mjs"]);
  for (const line of ["+export const last = 1;", "+// not committed", "+// new"])
    assert.ok(seen.diff.includes(line), line);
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
  for (const REPLY of [
    "I could not run git diff here, so I can't give a verdict.",
    "Verdict: ship / fix first",
    "",
  ])
    no(review(["codex", "--base", base], { REPLY }), /no verdict/);
  no(review(["codex", "--base", base], { CROSS_REVIEW_MINUTES: "ten" }), /CROSS_REVIEW_MINUTES/);
  no(review(["codex", "--base", base], { cwd: os.tmpdir() }), /isn't a git repository/);
  no(
    review(["codex", "--base", base], { HANGS: "1", CROSS_REVIEW_MINUTES: "0.01" }),
    /codex took longer than/,
  );
  fs.rmSync(path.join(bin, "codex"));
  no(
    review(["codex", "--base", base], { PATH: `${bin}:${path.dirname(process.execPath)}:/usr/bin:/bin` }),
    /codex isn't installed/,
  );
  fs.rmSync(path.join(app, ".claude"), { recursive: true });
  no(review(["claude", "--base", base]), /reviewer\.md/);
});

test("accepts the ways a verdict is really written", (t) => {
  const { base, review } = setup(t);
  for (const REPLY of [
    "## Verdict: fix first",
    "**Verdict:** ship",
    "- **Verdict**\n\nFix first.",
    "Verdict: **Ship**",
  ])
    assert.equal(review(["codex", "--base", base], { REPLY }).status, 0, REPLY);
});

test("works from a subfolder", (t) => {
  const { app, base, review } = setup(t);
  assert.equal(review(["codex", "--base", base], { cwd: path.join(app, ".claude") }).status, 0);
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
