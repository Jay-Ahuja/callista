// Tests for scripts/template-pr.mjs, with a fake `gh` and a local bare repo standing in for GitHub.
// Run: node --test tests/template/
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SCRIPT = path.resolve(import.meta.dirname, "../../scripts/template-pr.mjs");
const tmp = (p) => fs.mkdtempSync(path.join(os.tmpdir(), p));
const git = (cwd, ...a) =>
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@x", ...a], { cwd, encoding: "utf8" }).trim();

// The fake gh: auth status, `api repos/<repo> --jq .permissions.push`, and `repo clone <repo> <dir> -- <git args>`.
// Checked against gh 2.89.0 on 2026-12-13: `gh api repos/Jay-Ahuja/jay-ahuja-framework --jq .permissions.push`
// printed `true` for the owner. `gh repo clone` couldn't be run there (no GraphQL in that sandbox); per its docs it
// clones the default branch and passes the flags after `--` to `git clone`, which is what the fake does.
const FAKE_GH = path.join(tmp("fake-gh-"), "gh.mjs");
fs.writeFileSync(
  FAKE_GH,
  `#!/usr/bin/env node
import { execFileSync } from "node:child_process";
const [a, b, c, d, ...rest] = process.argv.slice(2);
const log = process.env.FAKE_GH_LOG; if (log) (await import("node:fs")).appendFileSync(log, process.argv.slice(2).join(" ") + "\\n");
if (a === "auth") process.exit(process.env.FAKE_GH_AUTH === "fail" ? 1 : 0);
if (a === "api") { console.log(process.env.FAKE_GH_PUSH ?? "true"); process.exit(0); }
if (a === "repo" && b === "clone") { execFileSync("git", ["clone", "-q", process.env.FAKE_GH_REMOTE, d, ...rest.slice(1)]); process.exit(0); }
process.exit(3);
`,
);
fs.chmodSync(FAKE_GH, 0o755);

function setup({ templateLine = "Template: https://github.com/jay/framework v3.5.0" } = {}) {
  // the "GitHub" template: a bare repo with one commit on main
  const remote = path.join(tmp("remote-"), "framework.git");
  git(os.tmpdir(), "init", "-q", "--bare", "-b", "main", remote);
  const seed = tmp("seed-");
  git(seed, "init", "-q", "-b", "main");
  fs.writeFileSync(path.join(seed, "README.md"), "template\n");
  git(seed, "add", ".");
  git(seed, "commit", "-qm", "init");
  git(seed, "push", "-q", remote, "main");
  // the app
  const root = tmp("app-");
  const app = path.join(root, "My Flashcards");
  fs.mkdirSync(app);
  git(app, "init", "-q");
  fs.writeFileSync(path.join(app, "CLAUDE.md"), `<!-- ${templateLine} -->\n# Project instructions\n`);
  return { remote, app, seed };
}

function prepare(ctx, env = {}) {
  const r = spawnSync(process.execPath, [SCRIPT, "prepare", "--app", ctx.app], {
    encoding: "utf8",
    env: { ...process.env, TEMPLATE_PR_GH: FAKE_GH, FAKE_GH_REMOTE: ctx.remote, ...env },
  });
  return { status: r.status, out: JSON.parse(r.stdout) };
}

test("clones the template fresh on a new retro branch named after the app and date", () => {
  const ctx = setup();
  const { status, out } = prepare(ctx);
  assert.equal(status, 0, JSON.stringify(out));
  const date = new Date().toISOString().slice(0, 10);
  assert.deepEqual(
    { ...out, dir: undefined },
    {
      ok: true,
      repo: "jay/framework",
      dir: undefined,
      branch: `retro/my-flashcards-${date}`,
      base: "main",
    },
  );
  assert.equal(git(out.dir, "rev-parse", "--abbrev-ref", "HEAD"), out.branch);
  assert.equal(fs.readFileSync(path.join(out.dir, "README.md"), "utf8"), "template\n");
  assert.ok(out.dir.startsWith(os.tmpdir()), "works in a temp folder, never the maintainer's own checkout");
});

test("picks the next free branch name when today's retro branch already exists", () => {
  const ctx = setup();
  const date = new Date().toISOString().slice(0, 10);
  git(ctx.seed, "push", "-q", ctx.remote, `main:refs/heads/retro/my-flashcards-${date}`);
  git(ctx.seed, "push", "-q", ctx.remote, `main:refs/heads/retro/my-flashcards-${date}-2`);
  assert.equal(prepare(ctx).out.branch, `retro/my-flashcards-${date}-3`);
});

test("refuses, with a reason, whenever a PR shouldn't or can't be opened", () => {
  const cases = [
    [{ templateLine: "no line here" }, {}, "no-template-line"],
    [{ templateLine: "Template: /Users/jay/Projects/framework v3.5.0" }, {}, "not-github"],
    [{}, { FAKE_GH_AUTH: "fail" }, "no-gh"],
    [{}, { FAKE_GH_PUSH: "false" }, "no-push-access"],
    [{}, { FAKE_GH_REMOTE: "/nonexistent/repo.git" }, "clone-failed"],
  ];
  for (const [opts, env, reason] of cases) {
    const { status, out } = prepare(setup(opts), env);
    assert.equal(status, 1, reason);
    assert.equal(out.ok, false, reason);
    assert.equal(out.reason, reason);
    assert.ok(out.message.length > 0);
  }
});

test("accepts SSH and .git forms of the GitHub URL", () => {
  for (const url of ["git@github.com:jay/framework.git", "https://github.com/jay/framework.git"]) {
    assert.equal(prepare(setup({ templateLine: `Template: ${url} v3.5.0` })).out.repo, "jay/framework");
  }
});

test("never pushes: the only gh calls are read-only checks and the clone", () => {
  const ctx = setup();
  const log = path.join(tmp("gh-log-"), "calls.txt");
  const { out } = prepare(ctx, { FAKE_GH_LOG: log });
  const calls = fs.readFileSync(log, "utf8").trim().split("\n");
  assert.deepEqual(
    calls.map((c) => c.split(" ").slice(0, 2).join(" ")),
    ["auth status", "api repos/jay/framework", "repo clone"],
  );
  assert.equal(
    git(ctx.seed, "ls-remote", "--heads", ctx.remote, "retro/*"),
    "",
    "no branch reached the remote",
  );
  assert.ok(out.ok);
});
