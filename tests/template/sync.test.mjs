// Tests for scripts/template-sync.mjs against throwaway git repos.  Run: node --test tests/template/
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SCRIPT = path.resolve(import.meta.dirname, "../../scripts/template-sync.mjs");
const sh = (cwd, cmd, ...a) => execFileSync(cmd, a, { cwd, stdio: ["ignore", "pipe", "pipe"] }).toString();
const write = (root, files) => {
  for (const [f, c] of Object.entries(files)) {
    const p = path.join(root, f);
    if (c === null) fs.rmSync(p, { force: true });
    else {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, c);
    }
  }
};
const read = (root, f) =>
  fs.existsSync(path.join(root, f)) ? fs.readFileSync(path.join(root, f), "utf8") : null;

const manifest = JSON.stringify({
  templateOnly: ["README.md", "template.json"],
  managed: [".claude/skills/", "docs/GUIDE.md"],
  merged: ["CLAUDE.md"],
});
const lines = (...l) => l.join("\n") + "\n";

function setup() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "sync-test-"));
  const tpl = path.join(root, "template");
  const app = path.join(root, "app");
  fs.mkdirSync(tpl);
  sh(tpl, "git", "init", "-q", "-b", "main");
  sh(tpl, "git", "config", "user.email", "t@example.com");
  sh(tpl, "git", "config", "user.name", "t");
  const v1 = {
    "template.json": manifest,
    "README.md": "template readme v1\n",
    "CLAUDE.md": lines("# Rules", "- rule one"),
    "docs/GUIDE.md": lines("guide v1"),
    ".claude/skills/a/SKILL.md": lines("a v1"),
    ".claude/skills/b/SKILL.md": lines("b line 1", "b line 2", "b line 3", "b line 4", "b line 5"),
    ".claude/skills/c/SKILL.md": lines("c v1"),
    ".claude/skills/e/SKILL.md": lines("e v1"),
    ".claude/skills/g/SKILL.md": lines("g v1"),
  };
  write(tpl, v1);
  sh(tpl, "git", "add", "-A");
  sh(tpl, "git", "commit", "-qm", "v1");
  sh(tpl, "git", "tag", "v1.0.0");
  write(tpl, {
    "README.md": "template readme v2\n",
    "CLAUDE.md": lines("# Rules", "- rule one", "- rule two (new)"),
    "docs/GUIDE.md": lines("guide v2"),
    ".claude/skills/a/SKILL.md": lines("a v2"),
    ".claude/skills/b/SKILL.md": lines("b line 1", "b line 2 UPSTREAM", "b line 3", "b line 4", "b line 5"),
    ".claude/skills/d/SKILL.md": lines("d new"),
    ".claude/skills/e/SKILL.md": null,
    ".claude/skills/g/SKILL.md": lines("g v2"),
  });
  sh(tpl, "git", "add", "-A");
  sh(tpl, "git", "commit", "-qm", "v2");
  sh(tpl, "git", "tag", "v1.1.0");
  // The app: created from v1.0.0, then customised.
  fs.mkdirSync(app);
  write(app, {
    ...v1,
    "README.md": "my app\n",
    "CLAUDE.md": lines("Template: https://example.com/t v1.0.0", "# Rules", "- rule one", "- my app rule"),
  });
  write(app, {
    ".claude/skills/b/SKILL.md": lines("b line 1", "b line 2", "b line 3", "b line 4 LOCAL", "b line 5"), // non-overlapping edit
    ".claude/skills/c/SKILL.md": lines("c v1 + my tweak"), // local-only change, template unchanged
    ".claude/skills/g/SKILL.md": lines("g MINE"), // overlapping edit
    ".claude/skills/mine/SKILL.md": lines("my own skill"), // app-only skill
    "docs/GUIDE.md": lines("guide   v1", ""), // reformatted by the app's formatter: not a real edit
  });
  return { tpl, app };
}

const run = (app, tpl, ...extra) => sh(app, "node", SCRIPT, "--template", tpl, "--json", ...extra);

test("dry run classifies every case and writes nothing", () => {
  const { tpl, app } = setup();
  const r = JSON.parse(run(app, tpl));
  assert.equal(r.from, "v1.0.0"); // read from CLAUDE.md
  assert.equal(r.to, "v1.1.0"); // newest tag
  const safe = Object.fromEntries(r.safe.map((s) => [s.file, s.action]));
  assert.deepEqual(safe, {
    ".claude/skills/a/SKILL.md": "update",
    ".claude/skills/d/SKILL.md": "add",
    ".claude/skills/e/SKILL.md": "delete",
    "docs/GUIDE.md": "update",
  });
  assert.deepEqual(r.conflicts.map((c) => c.file).sort(), [
    ".claude/skills/b/SKILL.md",
    ".claude/skills/g/SKILL.md",
  ]);
  assert.deepEqual(
    r.merged.map((m) => m.file),
    ["CLAUDE.md"],
  );
  const all = JSON.stringify(r);
  assert.ok(!all.includes("README.md"), "template-only files are never synced");
  assert.ok(!all.includes("skills/c/"), "a local-only change with no upstream change is left alone");
  assert.ok(!all.includes("skills/mine/"), "app-only files are left alone");
  assert.equal(read(app, ".claude/skills/a/SKILL.md"), "a v1\n", "dry run writes nothing");
  assert.ok(!fs.existsSync(path.join(app, ".template-sync")));
});

test("--apply writes only safe changes and prepares merge drafts", () => {
  const { tpl, app } = setup();
  const r = JSON.parse(run(app, tpl, "--apply"));
  assert.equal(read(app, ".claude/skills/a/SKILL.md"), "a v2\n");
  assert.equal(read(app, ".claude/skills/d/SKILL.md"), "d new\n");
  assert.equal(read(app, ".claude/skills/e/SKILL.md"), null);
  assert.equal(read(app, "README.md"), "my app\n");
  assert.equal(read(app, ".claude/skills/c/SKILL.md"), "c v1 + my tweak\n");
  // conflicts are untouched in place; drafts go to .template-sync/
  assert.equal(read(app, ".claude/skills/g/SKILL.md"), "g MINE\n");
  const b = r.conflicts.find((c) => c.file.includes("/b/"));
  assert.equal(b.mergedCleanly, true, "non-overlapping edits merge cleanly");
  assert.match(read(app, b.draft), /b line 2 UPSTREAM\n[\s\S]*b line 4 LOCAL/);
  const g = r.conflicts.find((c) => c.file.includes("/g/"));
  assert.equal(g.mergedCleanly, false, "overlapping edits are flagged");
  assert.match(read(app, g.draft), /<<<<<<< yours\ng MINE\n=======\ng v2\n>>>>>>> v1.1.0/);
  // merged files: the upstream diff, for Claude to apply into the app's own version
  const diff = read(app, r.merged[0].upstreamDiff);
  assert.match(diff, /\+- rule two \(new\)/);
  assert.ok(read(app, ".template-sync/report.json"));
});

// A template whose main moved on between releases. VERSION said 1.0.1 on three commits, but v1.0.1 was never tagged.
// "Use this template" copies main, so apps really do record versions like that (v3.4.3 did this to two apps).
function setupUntagged() {
  const { tpl, app } = setup();
  sh(tpl, "git", "checkout", "-q", "-b", "history", "v1.0.0");
  const commit = (files, msg) => {
    write(tpl, files);
    sh(tpl, "git", "add", "-A");
    sh(tpl, "git", "commit", "-qm", msg);
    return sh(tpl, "git", "rev-parse", "--short", "HEAD").trim();
  };
  commit({ VERSION: "1.0.1\n", ".claude/skills/a/SKILL.md": lines("a v1.0.1 early") }, "early 1.0.1");
  const origin = commit(
    { ".claude/skills/a/SKILL.md": lines("a v1.0.1"), ".claude/skills/h/SKILL.md": lines("h v1.0.1") },
    "the commit the app was copied from",
  );
  commit({ ".claude/skills/c/SKILL.md": lines("c v1.0.1 late") }, "late 1.0.1");
  commit(
    {
      VERSION: "1.2.0\n",
      ".claude/skills/a/SKILL.md": lines("a v1.2"),
      ".claude/skills/h/SKILL.md": lines("h v1.2"),
    },
    "v1.2",
  );
  sh(tpl, "git", "tag", "v1.2.0");
  write(app, {
    "CLAUDE.md": lines("Template: https://example.com/t v1.0.1", "# Rules", "- rule one"),
    ".claude/skills/a/SKILL.md": lines("a v1.0.1"),
    ".claude/skills/h/SKILL.md": lines("h v1.0.1"),
    ".claude/skills/c/SKILL.md": lines("c v1"),
  });
  return { tpl, app, origin };
}

test("a recorded version that was never tagged: finds the template commit the app was copied from", () => {
  const { tpl, app, origin } = setupUntagged();
  const r = JSON.parse(run(app, tpl));
  assert.equal(r.from, "v1.0.1");
  assert.equal(r.to, "v1.2.0");
  assert.equal(
    r.base,
    origin,
    "picks the closest of the commits whose VERSION is 1.0.1, not the first or last",
  );
  const safe = Object.fromEntries(r.safe.map((s) => [s.file, s.action]));
  assert.deepEqual(
    safe,
    {
      ".claude/skills/a/SKILL.md": "update",
      ".claude/skills/c/SKILL.md": "update",
      ".claude/skills/h/SKILL.md": "update",
    },
    "files the app never touched are safe, because the base is the real one",
  );
  assert.match(sh(app, "node", SCRIPT, "--template", tpl), new RegExp(`never tagged[\\s\\S]*${origin}`));
});

test("two commits fit an untagged version equally well: the older one is the base", () => {
  const { tpl, app, origin } = setupUntagged();
  // Now the app matches neither version of a and c, so the commit it came from ties with the later one.
  write(app, { ".claude/skills/a/SKILL.md": "mine\n", ".claude/skills/c/SKILL.md": "mine\n" });
  assert.equal(JSON.parse(run(app, tpl)).base, origin);
});

test("run from the template with --app, from another folder (how an app with an older script upgrades)", () => {
  const { tpl, app } = setupUntagged();
  const r = JSON.parse(sh(tpl, "node", SCRIPT, "--app", app, "--template", tpl, "--json", "--apply"));
  assert.equal(read(app, ".claude/skills/a/SKILL.md"), "a v1.2\n");
  assert.equal(r.conflicts.length, 0);
});

test("the instructions file moved from CLAUDE.md to AGENTS.md: diffs the new file against the old one", () => {
  const { tpl, app } = setup();
  write(tpl, {
    "AGENTS.md": lines("# Rules", "- rule one", "- rule two (new)", "- rule three (new)"),
    "CLAUDE.md": lines("@AGENTS.md"),
    "template.json": JSON.stringify({
      ...JSON.parse(manifest),
      merged: ["AGENTS.md", "CLAUDE.md"],
      movedFrom: { "AGENTS.md": "CLAUDE.md" },
      generated: [".agents/skills/"],
    }),
    ".agents/skills/a/SKILL.md": lines("a copy"),
  });
  sh(tpl, "git", "add", "-A");
  sh(tpl, "git", "commit", "-qm", "v2");
  sh(tpl, "git", "tag", "v2.0.0");
  const r = JSON.parse(run(app, tpl, "--apply")); // the version comes from CLAUDE.md
  assert.equal(r.from, "v1.0.0");
  assert.deepEqual(
    r.merged.map((m) => [m.file, m.movedFrom]),
    [
      ["AGENTS.md", "CLAUDE.md"],
      ["CLAUDE.md", undefined],
    ],
  );
  const diff = read(app, r.merged[0].upstreamDiff);
  assert.match(diff, /^\+- rule three \(new\)$/m);
  assert.doesNotMatch(diff, /^\+- rule one$/m, "a rule the app already has isn't new");
  assert.match(read(app, "CLAUDE.md"), /my app rule/, "the app's own file is left for the merge");
  assert.ok(!JSON.stringify(r).includes(".agents/"), "generated copies are never merged, only rewritten");

  // After the upgrade the version line lives in AGENTS.md, and CLAUDE.md is only an import.
  write(app, {
    "AGENTS.md": lines("Template: https://example.com/t v2.0.0", "# Rules"),
    "CLAUDE.md": "@AGENTS.md\n",
  });
  assert.equal(JSON.parse(run(app, tpl)).from, "v2.0.0");

  // From then on AGENTS.md is compared with itself, not with the import that CLAUDE.md has become.
  write(tpl, { "AGENTS.md": lines("# Rules", "- rule one", "- rule two (new)", "- rule four") });
  sh(tpl, "git", "commit", "-qam", "v2.1");
  sh(tpl, "git", "tag", "v2.1.0");
  const next = JSON.parse(run(app, tpl, "--apply"));
  assert.deepEqual(
    next.merged.map((m) => [m.file, m.movedFrom]),
    [["AGENTS.md", undefined]],
  );
  assert.doesNotMatch(read(app, next.merged[0].upstreamDiff), /^\+- rule one$/m);
});

test("refuses bad versions", () => {
  const { tpl, app } = setup();
  // The template never had this version, so it's a typo: stop, and name the closest release instead of using it.
  assert.throws(
    () => run(app, tpl, "--from", "v9.9.9"),
    /v9\.9\.9 not found[\s\S]*closest match[\s\S]*--from v1\.0\.0/,
  );
  assert.throws(() => run(app, tpl, "--from", "main"), /--from main isn't a vX\.Y\.Z version/);
  assert.throws(() => run(app, tpl, "--to", "v9.9.9"), /tag v9\.9\.9 not found/);
  assert.throws(() => run(app, tpl, "--from", "v1.1.0", "--to", "v1.0.0"), /newer than/);
});
