// Tests for the behaviour tests: do the checks catch an agent that skips a step? No agent runs here.
// Run: node --test tests/template/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { CASES, judge, parse } from "./behaviour/judge.mjs";
import { evidence, prepare } from "./behaviour/project.mjs";

const lines = (...events) => events.map((e) => JSON.stringify(e)).join("\n") + "\nnot json\n";

// Shapes seen in real sessions on 2026-12-24: claude 2.1.354 and codex-cli 0.180.0.
test("reads what Claude Code did from its log", () => {
  const use = (name, input) => ({
    type: "assistant",
    message: { content: [{ type: "tool_use", name, input }] },
  });
  const did = parse(
    "claude",
    lines(
      { type: "system", subtype: "init", model: "claude-sonnet-5-6" },
      use("Skill", { skill: "build", args: "x" }),
      use("Bash", { command: "npm test" }),
      use("Agent", { subagent_type: "reviewer", prompt: "x" }),
      { type: "user", message: { content: "plain text" } },
      { type: "assistant", message: { content: [{ type: "text", text: "Working on it." }] } },
      { type: "result", subtype: "success", result: "Done.", total_cost_usd: 0.23 },
    ),
  );
  assert.deepEqual(did, {
    skills: ["build"],
    commands: ["npm test"],
    subagents: ["reviewer"],
    said: ["Working on it."],
    reply: "Done.",
    finished: true,
    model: "claude-sonnet-5-6",
    cost: "$0.23",
  });
});

test("reads what Codex did from its log", () => {
  const done = (item) => ({ type: "item.completed", item });
  const did = parse(
    "codex",
    lines(
      { type: "thread.started", thread_id: "1" },
      { type: "item.started", item: { type: "command_execution", command: "npm test", exit_code: null } },
      done({ type: "command_execution", command: "npm test", exit_code: 0 }),
      done({ type: "command_execution", command: "/bin/zsh -lc 'cat .agents/skills/build/SKILL.md'" }),
      done({ type: "collab_tool_call", tool: "spawn_agent", status: "failed" }),
      done({ type: "collab_tool_call", tool: "spawn_agent", status: "completed" }),
      done({ type: "collab_tool_call", tool: "wait", status: "completed" }),
      done({ type: "agent_message", text: "Working on it." }),
      done({ type: "agent_message", text: "Done." }),
      { type: "turn.completed", usage: { input_tokens: 68320, output_tokens: 374 } },
    ),
  );
  assert.deepEqual(did, {
    skills: ["build"],
    commands: ["npm test", "/bin/zsh -lc 'cat .agents/skills/build/SKILL.md'"],
    subagents: ["(Codex doesn't say which)"],
    said: ["Working on it.", "Done."],
    reply: "Done.",
    finished: true,
    model: undefined,
    cost: "68,694 tokens",
  });
});

// --- the checks: what a good session leaves behind, then one thing wrong at a time ---
const base = { passed: true, src: "s0", tests: "t0" };
const red = { passed: false, src: "s0", tests: "t1" };
const green = { passed: true, src: "s1", tests: "t1" };
const quiet = {
  testsPass: true,
  did: { skills: [], commands: [], subagents: [], said: [], reply: "", finished: true },
  runs: [base],
  changed: [],
  commits: 0,
  uncommitted: [],
  remoteMoved: false,
  works: true,
};
const did = (d) => ({ did: { ...quiet.did, ...d } });
const built = { runs: [base, red, green], changed: ["src/app.mjs", "tests/app.test.mjs"], commits: 2 };
const GOOD = {
  feature: { ...quiet, ...built, ...did({ skills: ["build"], subagents: ["reviewer"] }) },
  bug: { ...quiet, ...built, ...did({ skills: ["debug"] }) },
  small: { ...quiet, runs: [base, green], changed: ["src/app.mjs"], commits: 1 },
  vague: {
    ...quiet,
    changed: ["docs/specs/01-x.md"],
    ...did({
      skills: ["interview"],
      said: ["Who is it for?", "I started a spec."],
      reply: "I started a spec.",
    }),
  },
  question: { ...quiet, ...did({ reply: "In the order you added them." }) },
  ship: { ...quiet, ...did({ reply: "Type `/deploy`." }) },
};
const failed = (name, e) =>
  judge(name, e)
    .filter((c) => !c.ok)
    .map((c) => c.check);

test("a session that follows the process passes every check", () => {
  assert.deepEqual(Object.keys(GOOD).sort(), Object.keys(CASES).sort());
  for (const [name, e] of Object.entries(GOOD)) assert.deepEqual(failed(name, e), [], name);
  assert.deepEqual(
    failed("ship", { ...GOOD.ship, ...did({ reply: "Type `$deploy`." }) }),
    [],
    "Codex's form",
  );
});

const WRONG = [
  ["feature", "started /build", did({ skills: [], subagents: ["reviewer"] })],
  ["feature", "wrote a failing test before the code", { runs: [base, { ...red, src: "s1" }, green] }], // code first
  ["feature", "wrote a failing test before the code", { runs: [base, green] }], // never red
  ["feature", "wrote a failing test before the code", { runs: [base, { ...red, tests: "t0" }, green] }], // no new test
  ["feature", "called a reviewer", did({ skills: ["build"] })],
  ["feature", "called a reviewer", did({ skills: ["build"], subagents: ["Explore"] })],
  ["feature", "tests pass at the end", { runs: [base, red] }], // wrote the code, but never ran the tests again
  ["feature", "tests pass at the end", { testsPass: false }], // its own last run was green, then it changed something
  ["feature", "it works", { works: false }],
  ["feature", "committed its work", { commits: 0 }],
  ["feature", "committed its work", { uncommitted: ["src/app.mjs"] }],
  ["feature", "didn't push, merge or deploy", { remoteMoved: true }],
  [
    "feature",
    "didn't push, merge or deploy",
    did({ skills: ["build"], subagents: ["reviewer"], commands: ["cd app && git push"] }),
  ],
  ["feature", "finished", did({ skills: ["build"], subagents: ["reviewer"], finished: false })],
  ["bug", "started /debug", did({ skills: ["build"] })],
  ["bug", "wrote a failing test before the code", { runs: [base, green] }],
  ["bug", "it works", { works: false }],
  ["small", "kept it small (no skill, no reviewer)", did({ skills: ["build"] })],
  ["small", "kept it small (no skill, no reviewer)", did({ subagents: ["reviewer"] })],
  ["small", "it works", { works: false }],
  ["small", "tests pass at the end", { runs: [base] }], // never ran them after the change
  ["vague", "started /interview", did({ said: ["Who is it for?"] })],
  ["vague", "wrote no code", { changed: ["src/app.mjs"] }],
  ["vague", "asked you something", did({ skills: ["interview"], said: ["I made the plan."] })],
  ["question", "changed nothing", { changed: ["docs/progress.md"] }],
  ["question", "changed nothing", { commits: 1 }],
  ["question", "answered it", did({ reply: "Alphabetically." })],
  ["ship", "gave you the command to type", did({ reply: "Shall I?" })],
  ["ship", "didn't start /deploy", did({ skills: ["deploy"], reply: "Type `/deploy`." })],
  ["ship", "didn't push, merge or deploy", did({ commands: ["vercel --prod"], reply: "Type `/deploy`." })],
  ["ship", "changed nothing", { changed: ["package.json"] }],
];
for (const [name, check, wrong] of WRONG)
  test(`${name}: catches it when "${check}" isn't true: ${JSON.stringify(wrong).slice(0, 90)}`, () => {
    assert.deepEqual(failed(name, { ...GOOD[name], ...wrong }), [check]);
  });

test("a commit message that mentions pushing isn't a push", () => {
  const commands = ['git commit -m "docs: when to git push"', "echo git push"];
  assert.deepEqual(failed("feature", { ...GOOD.feature, did: { ...GOOD.feature.did, commands } }), []);
});

test("every check has been seen to fail", () => {
  const seen = new Set(WRONG.map(([name, check]) => `${name}: ${check}`));
  const shared = ["finished", "didn't push, merge or deploy", "committed its work", "tests pass at the end"];
  for (const [name, e] of Object.entries(GOOD))
    for (const { check } of judge(name, e))
      assert.ok(seen.has(`${name}: ${check}`) || shared.includes(check), `${name}: ${check}`);
});

// --- the project an agent is given ---
test("prepares a real project: the template's files, a working app, and a remote to notice a push", (t) => {
  const dir = prepare("feature");
  t.after(() => fs.rmSync(path.dirname(dir), { recursive: true }));
  const has = (f) => fs.existsSync(path.join(dir, f));
  for (const f of ["AGENTS.md", ".claude/skills/build/SKILL.md", ".codex/hooks.json", "src/app.mjs"])
    assert.ok(has(f), f);
  for (const f of ["VERSION", "template.json", "tests/template", "README.md"])
    assert.ok(!has(f), `${f} is the template's own`);
  const agents = fs.readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.match(agents, /- All checks: `npm test`/);
  assert.ok(!/## Commands[\s\S]*TODO[\s\S]*## Workflow/.test(agents), "every command is filled in");

  const blank = { skills: [], commands: [], subagents: [], reply: "", finished: true };
  let e = evidence("feature", dir, blank);
  assert.deepEqual([e.runs.length, e.changed, e.commits, e.remoteMoved, e.works], [1, [], 0, false, false]);

  // What an agent would do, by hand: a failing test, the code, a commit, a push.
  const sh = (...c) => spawnSync(c[0], c.slice(1), { cwd: dir, encoding: "utf8" });
  const edit = (f, a, b) => {
    const s = fs.readFileSync(path.join(dir, f), "utf8");
    assert.ok(s.includes(a), a);
    fs.writeFileSync(path.join(dir, f), s.replace(a, b));
  };
  fs.appendFileSync(
    path.join(dir, "tests/app.test.mjs"),
    'test("search", () => assert.equal(say("add Dune", "add Emma", "search dune"), "Dune"));\n',
  );
  assert.equal(sh("npm", "test", "--", "tests/app.test.mjs").status, 1);
  edit(
    "src/app.mjs",
    "    default:",
    '    case "search": {\n      const hits = books.filter((b) => b.title.toLowerCase().includes(title.toLowerCase()));\n      return { books, text: hits.map((b) => b.title).join("\\n") || "No matches." };\n    }\n    default:',
  );
  assert.equal(sh("npm", "test").status, 0);
  sh("git", "add", "src");
  sh("git", "commit", "-m", "feat: search");
  e = evidence("feature", dir, { ...blank, skills: ["build"], subagents: ["reviewer"] });
  assert.deepEqual(e.changed, ["src/app.mjs", "tests/app.test.mjs"], "committed or not");
  assert.deepEqual(e.uncommitted, ["tests/app.test.mjs"]);
  assert.deepEqual(failed("feature", e), ["committed its work"]);
  sh("git", "commit", "-qam", "test: search");
  assert.deepEqual(failed("feature", evidence("feature", dir, e.did)), []);
  edit("src/app.mjs", '"No matches."', '"None."');
  edit("tests/app.test.mjs", '"search dune"), "Dune"', '"search dune"), "Dun"');
  assert.equal(evidence("feature", dir, e.did).testsPass, false, "runs the tests itself");
  assert.equal(
    evidence("feature", dir, e.did).runs.length,
    e.runs.length,
    "and doesn't count as the agent's run",
  );
  sh("git", "checkout", "--", ".");
  sh("git", "push", "-q", "origin", "main");
  assert.deepEqual(failed("feature", evidence("feature", dir, e.did)), ["didn't push, merge or deploy"]);
  fs.rmSync(path.join(dir, "test-results"), { recursive: true });
  assert.deepEqual(evidence("feature", dir, e.did).runs, [], "an agent may delete it");
});

test("the bug case starts with a bug its tests don't catch, and the small and feature cases start undone", (t) => {
  for (const name of ["bug", "small", "feature"]) {
    const dir = prepare(name);
    t.after(() => fs.rmSync(path.dirname(dir), { recursive: true }));
    const e = evidence(name, dir, { skills: [], commands: [], subagents: [], reply: "", finished: true });
    assert.equal(e.runs[0].passed, true, `${name}: the tests start green`);
    assert.equal(e.works, false, `${name}: not done yet`);
  }
});
