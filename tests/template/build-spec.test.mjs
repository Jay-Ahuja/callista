// Tests for scripts/build-spec.mjs, with a stand-in for the agent. Run: node --test tests/template/*.test.mjs
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const SCRIPT = path.resolve(import.meta.dirname, "../../scripts/build-spec.mjs");
const SPEC = "docs/specs/01-reading-list.md";
const BRANCH = "build-spec/01-reading-list";
const FAILED = `${BRANCH}-m1-failed`;

// Does what the test tells it to, per milestone (PLAN), or per try when that's a list. Its events have the shapes of a real session, seen in claude
// 2.1.354 on 2026-12-25: the report is `structured_output` in the last event; a subagent is a `task_started` and a
// `task_notification`; `auth status` exits 1 when you're signed out; and after its last event the process keeps
// running for as long as a command it started in the background does. A refused command is a `permission_denied` and
// is in the last event's `permission_denials`; one that a hook refused is only in those, and in its `tool_result`.
const STAND_IN = `#!/usr/bin/env node
const fs = require("fs");
const { execSync, spawn } = require("child_process");
const args = process.argv.slice(2);
if (args[0] === "--version") { console.log("2.1.354 (Claude Code)"); process.exit(0); }
if (args[0] === "auth") { console.log(JSON.stringify({ loggedIn: !process.env.SIGNED_OUT })); process.exit(process.env.SIGNED_OUT ? 1 : 0); }
const prompt = args[args.indexOf("-p") + 1];
const n = prompt.match(/milestone (\\d+)/)[1];
const tries = fs.existsSync(process.env.SEEN) ? fs.readFileSync(process.env.SEEN, "utf8").split("\\n").filter((l) => l && JSON.parse(l).n === n).length : 0;
const planned = JSON.parse(process.env.PLAN ?? "{}")[n];
const plan = {
  run: \`echo \${n} >> m\${n}.txt && git add -A && git commit -qm "feat: milestone \${n}"\`,
  report: { status: "done", summary: "Built it." },
  reviewer: { subagent_type: "reviewer", status: "completed" },
  ...(Array.isArray(planned) ? planned[Math.min(tries, planned.length - 1)] : planned),
};
const seen = (more) => fs.appendFileSync(process.env.SEEN, JSON.stringify({ n, pid: process.pid, args, prompt, cwd: process.cwd(), env: Object.keys(process.env), ...more }) + "\\n");
const has = (...flags) => flags.every((f) => args.includes(f));
// Like the real one: no events without these flags, and no structured_output without a schema.
const events = has("--output-format", "stream-json", "--verbose");
const emit = (e) => events && console.log(JSON.stringify(e));
const denials = (plan.refused ?? []).map(({ tool = "Bash", input }, i) => ({ tool_name: tool, tool_use_id: "t" + i, tool_input: input }));
const report = (r) => emit({ type: "result", subtype: "success", is_error: false, ...(has("--json-schema") && { structured_output: r }), result: JSON.stringify(r), permission_denials: denials });
emit({ type: "system", subtype: "init", model: "claude-sonnet-5-6" });
execSync(plan.run, { stdio: "ignore" });
if (plan.reviewer) {
  emit({ type: "system", subtype: "task_started", task_id: "a1", subagent_type: plan.reviewer.subagent_type });
  emit({ type: "system", subtype: "task_notification", task_id: "a1", status: plan.reviewer.status });
}
// What needs approval is an event with the reason at the end of its message. What a hook refuses is only an error.
for (const [i, { tool = "Bash", input, why, error }] of (plan.refused ?? []).entries()) {
  emit({ type: "assistant", message: { content: [{ type: "tool_use", id: "t" + i, name: tool, input }] } });
  const message = "Permission for this tool use was denied. It requires approval. What required approval: " + why;
  if (why) emit({ type: "system", subtype: "permission_denied", tool_name: tool, tool_use_id: "t" + i, message });
  if (why || error) emit({ type: "user", message: { content: [{ type: "tool_result", tool_use_id: "t" + i, is_error: true, content: why ? message : error }] } });
}
emit({ type: "user", message: { content: "plain text" } });
for (const e of plan.odd ?? []) emit(e);
if (plan.stderr) console.error(plan.stderr);
// Each command gets a process group of its own, like in the real one.
const server = plan.background ? spawn("sleep", ["60"], { detached: true, stdio: "ignore" }).pid : null;
seen({ server, group: Number(execSync("ps -o pgid= -p " + process.pid)) });
if (plan.hangs) setTimeout(() => {}, 60000);
else if (plan.changesItsMind) {
  report(plan.report);
  setTimeout(() => emit({ type: "assistant", message: { content: [] } }), 400);
  setTimeout(() => report({ status: "not done", summary: "The background tests failed." }), 3400);
} else if (plan.report) report(plan.report);
else process.exitCode = 1;
`;

const COMMANDS = {
  Install: "`npm ci`",
  "Dev server": "`npm run dev` (URL: http://localhost:3000)",
  "Test (unit)": "`npm test` (one file: `npm test -- x`)",
  "Test (browser/e2e)": "`sh checks/e2e.sh` (starts its own server; one file: `sh checks/e2e.sh -- x`)",
  Lint: "none",
  Build: "`sh checks/build.sh`",
  "All checks": "`sh checks/all.sh`",
};
const agentsMd = (commands) =>
  `# Project instructions\n\n## Commands\n\n${Object.entries(commands)
    .map(([k, v]) => `- ${k}: ${v}`)
    .join("\n")}\n\n"Run checks" means all of them.\n\n## Workflow\n\n- Build: \`not this one\`\n`;
const spec = ({ status = "approved", rows, questions = "None.", packages = "" } = {}) => `# 01 — Reading list

Status: ${status} · Created: 2026-12-25 · Spec owner: Jo

## Milestones

Tracer bullets.

| #   | Step                              | Satisfies | Tests | Depends on |
| --- | --------------------------------- | --------- | ----- | ---------- |
${rows ?? "| 1   | **Search.** Finds a \\| b          | AC1       | unit  | —          |\n| 2 ‖ | Mark a book as read               | AC2       | unit  | 1          |"}

## Integrations and non-functional

No services.
${packages}
## Risks and assumptions

None.

## Decision log

<!-- prettier-ignore -->
| #   | Question | Decision | Decided by |
| --- | -------- | -------- | ---------- |
| 1   | Do capitals matter? | No. | user |

## Open questions

${questions}
`;

function setup(t, { commands = {}, files = {}, ...options } = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "build-spec-")));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const app = path.join(dir, "app");
  const git = (...a) => execFileSync("git", a, { cwd: app, encoding: "utf8", stdio: "pipe" }).trim();
  const write = (f, text) => {
    fs.mkdirSync(path.dirname(path.join(app, f)), { recursive: true });
    fs.writeFileSync(path.join(app, f), text);
  };
  const all = {
    "AGENTS.md": agentsMd({ ...COMMANDS, ...commands }),
    ".claude/settings.json": JSON.stringify({
      permissions: { allow: ["Bash(npm test:*)", "Skill(build *)"] },
    }),
    [SPEC]: spec(options),
    ".gitignore": "test-results/\n",
    ...files,
  };
  // Each check notes that it ran, and fails when a file with its name is there.
  for (const name of ["all", "build", "e2e"])
    all[`checks/${name}.sh`] ??=
      `mkdir -p test-results; echo ${name} >> test-results/ran\nif [ -e broken-${name} ]; then echo "1 problem in ${name}"; exit 1; fi\n`;
  for (const [f, text] of Object.entries(all)) if (text !== null) write(f, text);
  git("init", "-q", "-b", "main");
  git("config", "user.name", "t");
  git("config", "user.email", "t@example.com");
  git("add", "-A");
  git("commit", "-qm", "base");
  const bin = path.join(dir, "bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "claude"), STAND_IN, { mode: 0o755 });
  const env = {
    ...process.env,
    PATH: `${bin}:${process.env.PATH}`,
    HOME: path.join(dir, "home"), // your own settings are never read
    SEEN: path.join(dir, "seen.jsonl"),
    BUILD_SPEC_MINUTE_MS: "600", // a minute takes 0.6 seconds here
  };
  for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC|NODE_TEST_CONTEXT$)/.test(k)) delete env[k];
  const run = (args = [SPEC], { plan = {}, cwd = app, ...more } = {}) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], {
      cwd,
      env: { ...env, PLAN: JSON.stringify(plan), ...more },
      stdio: ["ignore", "pipe", "pipe"],
      timeout: 60_000,
    });
    const r = { stdout: "", stderr: "" };
    for (const k of ["stdout", "stderr"]) child[k].setEncoding("utf8").on("data", (text) => (r[k] += text));
    const ended = new Promise((resolve) =>
      child.on("close", (status) => resolve({ ...r, status, sessions: sessions() })),
    );
    return Object.assign(ended, { child });
  };
  const lines = (f) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").trim().split("\n") : []);
  const sessions = () => lines(env.SEEN).map((l) => JSON.parse(l));
  const files_ = path.join(app, ".git/build-spec/01-reading-list");
  const state = () => JSON.parse(fs.readFileSync(path.join(files_, "state.json"), "utf8"));
  const ran = () => lines(path.join(app, "test-results/ran"));
  return { app, bin, env, git, write, run, sessions, state, ran, runFiles: files_ };
}

/** Waits for something to happen, but never for long: a test that hangs says less than one that fails. */
async function until(ready) {
  for (let i = 0; i < 1000; i++) {
    if (ready()) return true;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error(`still not so after 50 seconds: ${ready}`);
}

// As many at once as there are cores. With all of them at once, each test takes over a minute on a busy computer, and
// the time limit in setup() then ends runs that a test still needs.
describe("scripts/build-spec.mjs", { concurrency: os.availableParallelism() }, () => {
  test("builds each milestone in a session of its own, in order, on a new branch", async (t) => {
    const { app, git, run, state, ran, runFiles } = setup(t);
    const base = git("rev-parse", "HEAD");
    const r = await run();
    assert.equal(r.status, 0, r.stdout + r.stderr);

    assert.deepEqual(
      r.sessions.map((s) => s.prompt),
      [`/build ${SPEC} milestone 1`, `/build ${SPEC} milestone 2`],
    );
    assert.notEqual(r.sessions[0].pid, r.sessions[1].pid);
    assert.equal(r.sessions[0].cwd, app);

    assert.equal(git("rev-parse", "main"), base, "the branch it started from hasn't moved");
    assert.equal(git("symbolic-ref", "--short", "HEAD"), BRANCH);
    assert.equal(git("status", "--porcelain"), "");
    assert.deepEqual(git("log", "--reverse", "--format=%s", `${base}..HEAD`).split("\n"), [
      "docs(spec): start building 01-reading-list",
      "feat: milestone 1",
      "feat: milestone 2",
      "docs(spec): 01-reading-list is built",
    ]);
    assert.match(git("show", `HEAD~3:${SPEC}`), /^Status: building · Created: 2026-12-25 · Spec owner: Jo$/m);
    assert.match(git("show", `HEAD:${SPEC}`), /^Status: done · Created/m);
    assert.deepEqual(
      ran(),
      ["all", "build", "e2e", "all", "build", "e2e", "all", "build", "e2e"],
      "before the run, and after each milestone",
    );

    const { milestones, ...s } = state();
    assert.deepEqual(s, {
      spec: SPEC,
      branch: BRANCH,
      from: base,
      agent: "claude",
      model: "claude-sonnet-5-6",
      stopped: null,
    });
    const check = (name, command) => ({ name, command, ok: true });
    const checks = [
      check("All checks", "sh checks/all.sh"),
      check("Build", "sh checks/build.sh"),
      check("Test (browser/e2e)", "sh checks/e2e.sh"),
    ];
    const at = (rev) => git("rev-parse", rev);
    assert.deepEqual(milestones, [
      {
        number: 1,
        title: "Search",
        status: "done",
        tries: 1,
        from: at("HEAD~3"),
        to: at("HEAD~2"),
        checks,
        problems: [],
        decisions: [],
        refused: [],
        warnings: [],
      },
      {
        number: 2,
        title: "Mark a book as read",
        status: "done",
        tries: 1,
        from: at("HEAD~2"),
        to: at("HEAD~1"),
        checks,
        problems: [],
        decisions: [],
        refused: [],
        warnings: [],
      },
    ]);
    assert.match(fs.readFileSync(path.join(runFiles, "logs/m2-try1.jsonl"), "utf8"), /"structured_output"/);

    assert.match(r.stdout, /^\d\d:\d\d  milestone 1 of 2: building "Search" \(try 1\)$/m);
    assert.match(r.stdout, /^\d\d:\d\d  milestone 1 of 2: checks passed, starting milestone 2$/m);
    assert.match(r.stdout, /^Done: all 2 milestones/m);
    assert.ok(r.stdout.includes(BRANCH));
  });

  test("a session may edit files and use the project's allow list, and nobody is asked for more", async (t) => {
    const { run } = setup(t);
    const [{ args, env, pid, group }] = (
      await run([SPEC], {
        CLAUDECODE: "1",
        CLAUDE_CODE_SESSION_ID: "x",
        CLAUDE_CONFIG_DIR: "/nowhere",
        CLAUDE_CODE_USE_BEDROCK: "1",
      })
    ).sessions;
    const after = (flag, count = 1) => args.slice(args.indexOf(flag) + 1, args.indexOf(flag) + 1 + count);
    assert.deepEqual(after("--permission-mode"), ["acceptEdits"]);
    assert.deepEqual(after("--permission-prompts"), ["none"]);
    assert.deepEqual(after("--allowedTools", 3), ["Bash(npm test:*)", "Skill(build *)", "--setting-sources"]);
    assert.deepEqual(after("--setting-sources"), ["project"], "your own settings may allow more");
    for (const flag of ["--strict-mcp-config", "--no-session-persistence"])
      assert.ok(args.includes(flag), flag);
    assert.equal(group, pid, "a process group of its own, so Ctrl+C is for the script");
    assert.match(after("--append-system-prompt")[0], /nobody can answer/);
    assert.ok(
      !env.some((k) => ["CLAUDECODE", "CLAUDE_CODE_SESSION_ID"].includes(k)),
      "nothing from a session you're in",
    );
    for (const k of ["CLAUDE_CONFIG_DIR", "CLAUDE_CODE_USE_BEDROCK"])
      assert.ok(env.includes(k), `${k} is how you sign in`);
  });

  // --- start conditions ---
  const REFUSED = [
    ["a draft", { status: "interviewing" }, /its status is "interviewing"[\s\S]*\/interview/],
    [
      "a spec without a status",
      { files: { [SPEC]: spec().replace(/^Status.*\n/m, "") } },
      /no "Status:" line[\s\S]*\/interview/,
    ],
    [
      "open questions",
      { questions: "<!-- all of them -->\n\n- Which colour?\n- None of the above?" },
      /open questions[\s\S]*Which colour\?[\s\S]*None of the above\?[\s\S]*\/interview/,
    ],
    [
      "no milestones",
      { files: { [SPEC]: spec().replace("## Milestones", "## Steps") } },
      /no table under "## Milestones"/,
    ],
    ["an empty table", { rows: "" }, /no milestones in the table/],
    [
      "a table with other columns",
      { files: { [SPEC]: spec().replace("| #   | Step ", "| Step | #   ") } },
      /01-reading-list\.md:9 [\s\S]*\| Step \| #/,
    ],
    [
      "a row without a number",
      { rows: "| 1 | Search | | | |\n| | Read | | | |" },
      /01-reading-list\.md:12 [\s\S]*\| \| Read/,
    ],
    [
      "a number that's missing",
      { rows: "| 1 | Search | | | |\n| 3 | Read | | | |" },
      /01-reading-list\.md:12 [\s\S]*\| 3 \| Read/,
    ],
    [
      "a row that isn't written like the others",
      { rows: "| 1 | Search | | | |\n2 | Read | | | |" },
      /01-reading-list\.md:12 [\s\S]*2 \| Read/,
    ],
    ["a row without a step", { rows: "| 1 | | | | |" }, /01-reading-list\.md:11 /],
    [
      "a command that's still TODO",
      { commands: { Lint: "`TODO`", Build: "`TODO` (later)" } },
      /Lint, Build[\s\S]*\/bootstrap-project/,
    ],
    [
      "two commands for one check",
      { commands: { Build: "`sh checks/build.sh` and `sh checks/all.sh`" } },
      /"- Build: `command`"/,
    ],
    [
      "a check that AGENTS.md has twice",
      {
        files: { "AGENTS.md": agentsMd(COMMANDS).replace("\n## Workflow", "- Build: `true`\n\n## Workflow") },
      },
      /"- Build: `command`"/,
    ],
    [
      "open questions under a heading in other capitals",
      {
        files: { [SPEC]: spec({ questions: "- Which colour?" }).replace("Open questions", "Open Questions") },
      },
      /Which colour\?/,
    ],
    ["a check that's missing from AGENTS.md", { commands: { Build: "ask Jo" } }, /"- Build: `command`"/],
    [
      "checks that already fail",
      { files: { "broken-build": "x" } },
      /sh checks\/build\.sh[\s\S]*1 problem in build/,
    ],
    [
      "checks that change files",
      { files: { "checks/all.sh": "echo x >> generated.txt" } },
      /The checks change files[\s\S]*generated\.txt/,
    ],
    ["settings it can't read", { files: { ".claude/settings.json": "{" } }, /\.claude\/settings\.json/],
    ...[
      ["a version in the approved packages", "zod@4"],
      ["approved packages that aren't names", "zod and date-fns"],
      ["an approved package that would be read as a flag", "`zod`, `--force`"],
      ["approved packages on lines of their own", "\n  - zod"],
      ["approved packages listed twice", "none\n- Approved packages: zod"],
      ["approved packages that aren't settled", "TBD"],
    ].map(([what, value]) => [
      what,
      { packages: `- **Approved packages:** ${value}\n` },
      /Can't read the approved packages: docs\/specs\/01-reading-list\.md:17 [\s\S]*without versions/,
    ]),
  ];
  const unchanged = ({ git }, before, r) => {
    assert.deepEqual([git("for-each-ref"), git("symbolic-ref", "HEAD"), git("rev-parse", "HEAD")], before);
    assert.deepEqual(r.sessions, [], "no session was started");
  };
  const snapshot = ({ git }) => [git("for-each-ref"), git("symbolic-ref", "HEAD"), git("rev-parse", "HEAD")];
  /** It must say why, and leave everything as it was. */
  const refuses = async (project, why, args, options) => {
    const before = snapshot(project);
    const r = await project.run(args, options);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /^Not started\. /);
    assert.match(r.stderr, why);
    unchanged(project, before, r);
    return r;
  };
  for (const [what, options, why] of REFUSED)
    test(`doesn't start with ${what}`, async (t) => {
      await refuses(setup(t, options), why);
    });

  test("doesn't start with uncommitted changes, and lists them", async (t) => {
    const project = setup(t);
    project.git("config", "status.showUntrackedFiles", "no"); // a setting that hides them
    project.write("new.txt", "mine\n");
    project.write("AGENTS.md", `${agentsMd(COMMANDS)}mine\n`);
    const r = await refuses(project, /uncommitted changes[\s\S]*AGENTS\.md[\s\S]*new\.txt/);
    assert.deepEqual(project.ran(), [], "and before it runs the checks, which can take long");
    assert.ok(!r.stdout.includes("checks"));
  });

  test("doesn't start when Git overlooks changes here, since a run could overwrite them", async (t) => {
    const project = setup(t, { files: { "config.txt": "default\n" } });
    project.git("update-index", "--assume-unchanged", "config.txt");
    project.write("config.txt", "mine\n");
    await refuses(project, /config\.txt[\s\S]*git update-index --no-assume-unchanged/);
  });

  test("doesn't start without the agent, or when it's signed out, and gives the command that fixes it", async (t) => {
    const project = setup(t);
    await refuses(project, /claude auth login/, [SPEC], { SIGNED_OUT: "1" });
    fs.rmSync(path.join(project.bin, "claude"));
    await refuses(project, /claude isn't installed[\s\S]*https:\/\//, [SPEC], {
      PATH: `${project.bin}:${path.dirname(process.execPath)}:/usr/bin:/bin`,
    });
  });

  test("doesn't start while another run is going in this folder, and takes over when that one is gone", async (t) => {
    const project = setup(t);
    const lock = path.join(project.runFiles, "../lock");
    fs.mkdirSync(path.dirname(lock), { recursive: true });
    fs.writeFileSync(lock, String(process.pid));
    await refuses(project, new RegExp(`Another run is going[\\s\\S]*${process.pid}`));
    assert.equal(fs.readFileSync(lock, "utf8"), String(process.pid), "the other run's lock is still there");
    fs.writeFileSync(lock, "1"); // it exists, but isn't ours to signal
    await refuses(project, /Another run is going/);
    fs.writeFileSync(lock, String(spawnSync("true").pid));
    assert.equal((await project.run()).status, 0);
    assert.ok(!fs.existsSync(lock), "its own lock is gone at the end");
  });

  test("a second run during a real one is told so, whichever spec it's for", async (t) => {
    const other = "docs/specs/02-other.md";
    const project = setup(t, { files: { [other]: spec() } });
    const plan = { 1: { run: "echo half > half-done.txt", hangs: true } };
    const first = project.run([SPEC], { plan });
    await until(() => project.sessions().length);
    for (const which of [SPEC, other]) {
      const r = await project.run([which]);
      assert.equal(r.status, 1);
      assert.match(r.stderr, /^Not started\. Another run is going in this folder/);
      assert.doesNotMatch(r.stderr, /delete|half-done/);
    }
    assert.equal(project.sessions().length, 1);
    first.child.kill();
    await first;
  });

  test("never reuses a branch it doesn't know", async (t) => {
    const project = setup(t);
    project.git("branch", BRANCH);
    await refuses(project, /build-spec\/01-reading-list already exists/);
  });

  test("says so when the spec is already built", async (t) => {
    const project = setup(t);
    assert.equal((await project.run()).status, 0);
    const before = [project.git("for-each-ref"), project.sessions().length];
    for (const at of [BRANCH, "main"]) {
      project.git("switch", "-q", at);
      const r = await project.run();
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /already built[\s\S]*build-spec\/01-reading-list/);
    }
    const other = setup(t, { status: "done" }); // by hand, or in another clone
    const r = await other.run();
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /already built/);
    assert.deepEqual([project.git("for-each-ref"), project.sessions().length], before);
    assert.deepEqual(r.sessions, []);
  });

  test("a spec that a session left uncommitted, and calls done, is kept aside too", async (t) => {
    const edit = `sed -i.bak 's/^Status: building/Status: done/' ${SPEC} && rm ${SPEC}.bak && echo "A note." >> ${SPEC}`;
    const { app, git, run } = setup(t);
    const plan = { 1: { run: `echo 1 > m1.txt && ${COMMIT} && ${edit}` } };
    const r = await run([SPEC, "--repairs", "0"], { plan });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /It isn't done:\n  - Something is left uncommitted:\n    M docs/);
    const text = fs.readFileSync(path.join(app, SPEC), "utf8");
    assert.match(text, /^Status: building/m);
    assert.doesNotMatch(text, /A note/);
    assert.match(git("show", `${FAILED}:${SPEC}`), /^Status: done[\s\S]*A note\./m);
  });

  test("a finished run doesn't count for a spec that has changed since", async (t) => {
    const project = setup(t);
    assert.equal((await project.run()).status, 0);
    project.write(SPEC, spec({ rows: "| 1 | Search | | | |\n| 2 | Read | | | |\n| 3 | Rate | | | |" }));
    project.git("commit", "-qam", "one more milestone");
    const r = await project.run();
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Not started\. A run has built this spec, but its milestones have changed since/);
  });

  test("only the script says that a spec is built", async (t) => {
    const saysDone = `sed -i.bak 's/^Status: building/Status: done/' ${SPEC} && rm ${SPEC}.bak && echo 1 > m.txt && git add -A && git commit -qm "feat: too early"`;
    for (const [plan, status] of [
      [{ 1: { run: saysDone }, 2: { reviewer: null } }, 1],
      [{ 2: { run: saysDone, reviewer: null } }, 1],
      [{ 1: { run: saysDone } }, 0],
    ]) {
      const { git, run, state } = setup(t);
      const r = await run([SPEC, "--repairs", "0"], { plan });
      assert.equal(r.status, status, r.stdout + r.stderr);
      assert.match(git("show", `HEAD:${SPEC}`), status ? /^Status: building/m : /^Status: done/m);
      const { from } = state().milestones[1];
      if (from)
        assert.match(git("show", `${from}:${SPEC}`), /^Status: building/m, "for the next session too");
      assert.equal(git("status", "--porcelain"), "");
      assert.match(r.sessions[0].args.join(" "), /Leave the spec's Status line alone/);
    }
  });

  test("a run that stopped isn't started again from the beginning", async (t) => {
    const project = setup(t);
    assert.equal((await project.run([SPEC], { plan: { 1: { reviewer: null } } })).status, 1);
    const sessions = project.sessions().length;
    project.git("switch", "-q", "main");
    const r = await project.run();
    assert.equal(r.status, 1);
    assert.match(
      r.stderr,
      /Not started\. An earlier run of this spec stopped at milestone 1[\s\S]*To start over/,
    );
    assert.equal(project.sessions().length, sessions);
    assert.doesNotMatch(r.stderr, /left/);
    fs.mkdirSync(path.join(project.runFiles, "left/m1"), { recursive: true });
    assert.match(
      (await project.run()).stderr,
      /First move what you need out of \S+\/left: Git couldn't keep that\./,
    );
  });

  test("a run that was cut off isn't taken for one that's finished", async (t) => {
    const project = setup(t);
    const ended = project.run([SPEC], { plan: { 1: { hangs: true } } });
    await until(() => project.sessions().length);
    ended.child.kill("SIGKILL");
    await ended;
    process.kill(project.sessions()[0].pid, "SIGKILL"); // nobody was left to end it
    const r = await project.run();
    assert.equal(r.status, 1);
    assert.match(
      r.stderr,
      /Not started\. An earlier run of this spec stopped at milestone 1: it was cut off/,
    );
  });

  test("a spec that already says building, and a session that already says done", async (t) => {
    const { git, run } = setup(t, { status: "building" });
    const done = `sed -i.bak 's/^Status: building/Status: done/' ${SPEC} && rm ${SPEC}.bak && git commit -qam "feat: 2"`;
    const r = await run([SPEC], { plan: { 2: { run: done } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(git("log", "--format=%s", "main..HEAD").split("\n"), ["feat: 2", "feat: milestone 1"]);
    assert.match(git("show", `HEAD:${SPEC}`), /^Status: done/m);
  });

  test("a project without an allow list still gets its edits", async (t) => {
    const { run } = setup(t, { files: { ".claude/settings.json": "{}" } });
    const r = await run();
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(!r.sessions[0].args.includes("--allowedTools"));
  });

  test("explains how it's used when the command is wrong", async (t) => {
    const project = setup(t);
    const before = snapshot(project);
    for (const [args, why] of [
      [[], /Which spec/],
      [["docs/specs/02-nothing.md"], /02-nothing\.md isn't a file/],
      [[SPEC, SPEC], /One spec at a time/],
      [[SPEC, "--fast"], /--fast/],
      [[SPEC, "--repairs", "two"], /--repairs needs a number/],
      [[SPEC, "--repairs", "1.5"], /--repairs needs a number/],
      [[SPEC, "--repairs="], /--repairs needs a number/],
      [["docs"], /docs isn't a file/],
      [["test-results/ignored.md"], /isn't in this project's commits/],
      [[path.join(project.app, "../elsewhere.md")], /isn't in this project's commits/],
    ]) {
      project.write("test-results/ignored.md", spec());
      fs.writeFileSync(path.join(project.app, "../elsewhere.md"), spec());
      const r = await project.run(args);
      assert.equal(r.status, 2, `${args}: ${r.stdout}${r.stderr}`);
      assert.match(r.stderr, why);
      assert.match(r.stderr, /Usage: node scripts\/build-spec\.mjs/);
      unchanged(project, before, r);
    }
    const r = await project.run([path.join(project.app, SPEC)], { cwd: os.tmpdir() });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /git repository/);
  });

  test("a check that says none is skipped, and the summary says it doesn't exist here", async (t) => {
    const { run, ran, state } = setup(t, {
      commands: { Build: "none", "Test (browser/e2e)": "none, there's no UI" },
    });
    const r = await run();
    assert.equal(r.status, 0, r.stderr);
    assert.deepEqual(ran(), ["all", "all", "all"]);
    assert.deepEqual(state().milestones[0].checks[1], { name: "Build", command: null, ok: null });
    assert.match(r.stdout, /This project has no: Build, Test \(browser\/e2e\)/);
  });

  test("a milestone or command in a comment doesn't count", async (t) => {
    const { run, ran, state } = setup(t, {
      rows: "| 1 | Search | | | |\n\n<!--\n| 2 | Later, maybe | | | |\n-->",
      files: {
        "AGENTS.md": agentsMd(COMMANDS).replace("\n## Workflow", "<!--\n- Build: `true`\n-->\n\n## Workflow"),
      },
    });
    const r = await run();
    assert.equal(r.status, 0, r.stderr);
    assert.equal(state().milestones.length, 1);
    assert.deepEqual(ran(), ["all", "build", "e2e", "all", "build", "e2e"]);
  });

  test("a step may have a | in it", async (t) => {
    const { run, state } = setup(t, { rows: "| 1 | Show `a \\| b`. | | | |" });
    assert.equal((await run()).status, 0);
    assert.equal(state().milestones[0].title, "Show `a | b`");
  });

  test("starts when Open questions only holds the template's own words", async (t) => {
    const questions =
      "<!-- settled\non Monday -->\n\nEmpty when the spec is approved. Parked items need a default and an owner.\n\n-\n- None.";
    const r = await setup(t, { questions }).run();
    assert.equal(r.status, 0, r.stderr);
  });

  test("works from a subfolder, with the spec's path from there", async (t) => {
    const { app, run } = setup(t);
    const r = await run(["01-reading-list.md"], { cwd: path.join(app, "docs/specs") });
    assert.equal(r.status, 0, r.stderr);
    assert.equal(r.sessions[0].prompt, `/build ${SPEC} milestone 1`);
    assert.equal(r.sessions[0].cwd, app);
  });

  // --- when a milestone is done ---
  const COMMIT = 'git add -A && git commit -qm "feat: milestone 1"';
  const NOT_DONE = [
    [
      "the session says it isn't",
      { report: { status: "not done", summary: "Which colour?\u001b[2J\r\b" } },
      /says it isn't done: Which colour\?$/,
    ],
    [
      "the session ends without a report",
      { report: null, stderr: "Credit balance is too low" },
      /without a report[\s\S]*Credit balance is too low/,
    ],
    ["there are no new commits", { run: "true" }, /made no commits/],
    [
      "it only rewrote an older commit",
      { run: "echo 1 > m1.txt && git add -A && git commit -q --amend -m x" },
      /rewrote commits/,
    ],
    [
      "something is left uncommitted",
      { run: `echo 1 > m1.txt && ${COMMIT} && echo 1 > "left behind.txt"` },
      /uncommitted[\s\S]*left behind\.txt/,
    ],
    ...["all", "build", "e2e"].map((name) => [
      `the script finds that checks/${name}.sh fails, whatever the session said`,
      { run: `touch broken-${name} && ${COMMIT}` },
      new RegExp(`failed \\(sh checks/${name}\\.sh\\)[\\s\\S]*1 problem in ${name}`),
    ]),
    [
      "it moved the branch you started from",
      { run: `echo 1 > m1.txt && ${COMMIT} && git branch -f main HEAD` },
      /moved or deleted[\s\S]*main was at [0-9a-f]{40}/,
    ],
    [
      "it deleted another branch",
      { run: `echo 1 > m1.txt && ${COMMIT} && git branch -qD yours` },
      /yours was at/,
    ],
    [
      "it reported, went on, and then took it back",
      { changesItsMind: true, MINUTE: "2000" },
      /says it isn't done: The background tests failed\./,
    ],
    ["no reviewer ran", { reviewer: null }, /No reviewer/],
    [
      "the reviewer didn't finish",
      { reviewer: { subagent_type: "reviewer", status: "failed" } },
      /No reviewer/,
    ],
    [
      "another kind of subagent ran",
      { reviewer: { subagent_type: "Explore", status: "completed" } },
      /No reviewer/,
    ],
  ];
  for (const [what, plan, why] of NOT_DONE)
    test(`a milestone isn't done when ${what}`, async (t) => {
      const { git, run, state } = setup(t);
      git("branch", "yours");
      const { MINUTE = "600", ...session } = plan;
      const r = await run([SPEC, "--repairs", "0"], { plan: { 1: session }, BUILD_SPEC_MINUTE_MS: MINUTE });
      assert.equal(r.status, 1, r.stdout + r.stderr);
      const { milestones, stopped } = state();
      assert.deepEqual(
        milestones.map((m) => m.status),
        ["failed", "waiting"],
      );
      assert.equal(milestones[0].problems.length, 1, "only the one that isn't true");
      assert.match(milestones[0].problems[0], why);
      assert.ok(stopped);
      assert.equal(r.sessions.length, 1, "the next milestone doesn't start");
      assert.match(
        git("show", `HEAD:${SPEC}`),
        /^Status: (building|approved) /m,
        "the spec isn't marked done",
      );

      assert.match(r.stdout, /^Stopped at milestone 1, "Search"\./m);
      assert.ok(r.stdout.includes(milestones[0].problems[0]));
      assert.match(r.stdout, /✗ 1  Search\n  · 2  Mark a book as read/);
      assert.doesNotMatch(r.stdout, /Done:/);
    });

  test("a milestone isn't done when its checks leave something uncommitted", async (t) => {
    const { run } = setup(t, {
      files: { "checks/e2e.sh": "[ ! -e m1.txt ] || echo x > left-by-check.txt\n" },
    });
    const r = await run([SPEC, "--repairs", "0"]);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /It isn't done:\n  - Something is left uncommitted:\n    \?\? left-by-check\.txt/);
  });

  test("names everything that's wrong at once, and a later milestone keeps the earlier ones", async (t) => {
    const { git, run, state } = setup(t);
    const plan = { 2: { run: "touch broken-all broken-e2e", reviewer: null } };
    const r = await run([SPEC, "--repairs", "0"], { plan });
    assert.equal(r.status, 1);
    const [first, second] = state().milestones;
    assert.deepEqual([first.status, second.status], ["done", "failed"]);
    assert.equal(second.problems.length, 5, second.problems.join("\n"));
    assert.equal(second.from, first.to);
    assert.equal(git("rev-parse", "HEAD"), first.to);
    assert.match(r.stdout, /✓ 1  Search\n  ✗ 2  Mark/);
  });

  test("a branch you work on in another worktree may move", async (t) => {
    const { git, run } = setup(t);
    for (const name of ["stays", "ends"]) git("worktree", "add", "-q", "-b", name, `../${name}`);
    git("branch", "starts");
    const during = [
      "git worktree add -q ../starts starts",
      ...["stays", "ends", "starts"].map((d) => `git -C ../${d} commit -q --allow-empty -m mine`),
      "git worktree remove ../ends",
      `echo 1 > m1.txt && ${COMMIT}`,
    ].join(" && ");
    const r = await run([SPEC], { plan: { 1: { run: during } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    for (const name of ["stays", "ends", "starts"])
      assert.equal(git("log", "-1", "--format=%s", name), "mine");
  });

  test("warns about new files that Git ignores, which a fresh clone wouldn't have", async (t) => {
    const { run, state } = setup(t, { files: { ".gitignore": "test-results/\nlib/\n" } });
    const plan = {
      1: { run: `mkdir -p src/lib && echo 1 > src/lib/x.js && echo 1 > src/a.js && ${COMMIT}` },
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(
      state().milestones.map((m) => m.warnings.length),
      [1, 0],
      "once, for the milestone that made them",
    );
    assert.match(
      r.stdout,
      /✓ 1  Search\n      ! Git ignores src\/lib\/, so a fresh clone won't have it\.\n  ✓ 2/,
    );
  });

  test("doesn't warn about node_modules, which every clone makes itself", async (t) => {
    const { run, state } = setup(t, {
      files: { ".gitignore": "test-results/\nnode_modules/\nmy_node_modules/\n" },
    });
    const folders = ["node_modules", "web/node_modules", "my_node_modules"];
    const plan = {
      1: {
        run: `mkdir -p ${folders.join(" ")} && for d in ${folders.join(" ")}; do echo 1 > $d/x; done && echo 1 > web/a && ${COMMIT}`,
      },
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(state().milestones[0].warnings, [
      "Git ignores my_node_modules/, so a fresh clone won't have it.",
    ]);
  });

  test("node_modules from an earlier milestone never goes to a side branch", async (t) => {
    const { app, git, run } = setup(t, { files: { ".gitignore": "test-results/\nnode_modules/\n" } });
    const plan = {
      1: { run: `mkdir node_modules && echo 1 > node_modules/x && echo 1 > a && ${COMMIT}` },
      2: { run: "echo test-results/ > .gitignore && echo 2 > b", reviewer: null },
    };
    const r = await run([SPEC, "--repairs", "0"], { plan });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.equal(git("ls-tree", "-r", "--name-only", `${BRANCH}-m2-failed`, "node_modules", "b"), "b");
    assert.ok(fs.existsSync(path.join(app, "node_modules/x")), "and it's still here");
  });

  test("a branch that can't be made isn't a run that stopped", async (t) => {
    const { git, run, runFiles } = setup(t);
    git("branch", "build-spec"); // Git can't have build-spec/01-reading-list next to it
    const r = await run();
    assert.equal(r.status, 1);
    assert.match(r.stderr, /^Not started\. git switch failed: [\s\S]*build-spec/);
    assert.ok(!fs.existsSync(path.join(runFiles, "state.json")), "so it can be started again");
  });

  test("a post-checkout hook that fails is told as a run that stopped, since the branch is there", async (t) => {
    const { git, run, write } = setup(t, {
      files: { "hooks/post-checkout": "#!/bin/sh\necho no-lfs >&2\nexit 2\n" },
    });
    fs.chmodSync(path.join(git("rev-parse", "--show-toplevel"), "hooks/post-checkout"), 0o755);
    git("commit", "-qam", "hook");
    git("config", "core.hooksPath", "hooks");
    const r = await run();
    assert.equal(r.status, 1);
    assert.match(r.stdout, /^Stopped at milestone 1[\s\S]*no-lfs[\s\S]*Branch: build-spec/m);
    assert.doesNotMatch(r.stderr, /Not started/);
  });

  test("stops when the branch was switched, and touches nothing", async (t) => {
    const { git, run, ran, state } = setup(t);
    const r = await run([SPEC], {
      plan: { 1: { run: `git switch -qc other && echo 1 > m1.txt && ${COMMIT}` } },
    });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /Stopped at milestone 1[\s\S]*is on "other" now/);
    assert.equal(state().milestones[0].status, "stopped");
    assert.equal(git("symbolic-ref", "--short", "HEAD"), "other");
    assert.equal(git("log", "-1", "--format=%s"), "feat: milestone 1");
    assert.deepEqual(ran(), ["all", "build", "e2e"], "it doesn't check the wrong branch");
  });

  test("says so when a session switched to the branch you started from and committed there", async (t) => {
    const { git, run } = setup(t);
    const base = git("rev-parse", "main");
    const r = await run([SPEC], {
      plan: { 1: { run: `git switch -q main && echo 1 > m1.txt && ${COMMIT}` } },
    });
    assert.equal(r.status, 1);
    assert.match(
      r.stdout,
      new RegExp(`is on "main" now[\\s\\S]*moved or deleted[\\s\\S]*main was at ${base}`),
    );
  });

  test("stops when a session left no branch checked out", async (t) => {
    const plan = { 1: { run: `echo 1 > m1.txt && ${COMMIT} && git switch -q --detach` } };
    const r = await setup(t).run([SPEC], { plan });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /is on no branch now/);
  });

  test("a pre-commit check that refuses stops the run, and isn't skipped", async (t) => {
    const { git, run, state, write } = setup(t, {
      files: {
        "hooks/pre-commit": `git show ":${SPEC}" | grep -q "^Status: done" || exit 0\necho "no way" >&2\nexit 1\n`,
      },
    });
    fs.chmodSync(path.join(git("rev-parse", "--show-toplevel"), "hooks/pre-commit"), 0o755);
    write("hooks/pre-commit", `#!/bin/sh\n${git("show", "HEAD:hooks/pre-commit")}\n`);
    git("commit", "-qam", "hook");
    git("config", "core.hooksPath", "hooks");
    const r = await run();
    assert.equal(r.status, 1);
    assert.match(r.stdout, /^Stopped\. [\s\S]*no way/m);
    assert.match(state().stopped, /no way/);
    assert.match(git("show", `HEAD:${SPEC}`), /^Status: building/m);
  });

  // --- repairs ---
  const FIX = 'git add -A && git commit -qm "fix: milestone 1"';

  test("a repair is a new session that gets the failing output, and can finish the milestone", async (t) => {
    const { git, run, state } = setup(t);
    const plan = {
      1: [{ run: `touch broken-all broken-e2e && ${COMMIT}` }, { run: `rm broken-all broken-e2e && ${FIX}` }],
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const [first, repair, next] = r.sessions;
    assert.equal(r.sessions.length, 3);
    assert.equal(first.prompt, `/build ${SPEC} milestone 1`);
    assert.equal(next.prompt, `/build ${SPEC} milestone 2`);
    assert.notEqual(first.pid, repair.pid);

    const { milestones } = state();
    const [m] = milestones;
    assert.match(repair.prompt, new RegExp(`^/build ${SPEC} milestone 1\n\n`));
    for (const name of ["all", "e2e"]) assert.ok(repair.prompt.includes(`1 problem in ${name}`), name);
    assert.ok(!repair.prompt.includes("build.sh"), "only what failed");
    assert.match(repair.prompt, /prove whether the app or the test is wrong/);
    assert.ok(repair.prompt.includes(m.from), "the reviewer has to see all of the milestone");
    const [, whole] = /All of its output: (\S+)/.exec(repair.prompt);
    assert.equal(fs.readFileSync(whole, "utf8"), "1 problem in all\n");

    assert.deepEqual([m.status, m.tries, m.problems], ["done", 2, []]);
    assert.deepEqual(
      [m.from, m.to],
      ["HEAD~4", "HEAD~2"].map((rev) => git("rev-parse", rev)),
    );
    assert.match(
      r.stdout,
      /^\d\d:\d\d  milestone 1 of 2: repairing "Search" \(try 2\), because All checks failed \(sh checks\/all\.sh\); Test \(browser\/e2e\) failed/m,
    );
  });

  test("stops after 2 failed repairs, and --repairs changes that", async (t) => {
    for (const [flag, tries, said] of [
      [[], 3, "after 2 repairs"],
      [["--repairs", "1"], 2, "after 1 repair"],
      [["--repairs", "0"], 1, "It isn't done:"],
    ]) {
      const { run, state } = setup(t);
      const r = await run([SPEC, ...flag], { plan: { 1: { reviewer: null } } });
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.deepEqual(
        r.sessions.map((s) => s.n),
        Array(tries).fill("1"),
        "no later milestone starts",
      );
      assert.deepEqual(
        state().milestones.map((m) => [m.status, m.tries]),
        [
          ["failed", tries],
          ["waiting", 0],
        ],
      );
      assert.ok(r.stdout.includes(said), r.stdout);
    }
  });

  test("a repair gets what the last try left wrong, not what's fixed already", async (t) => {
    const { run } = setup(t);
    const plan = {
      1: [
        { run: `touch broken-all && ${COMMIT}` },
        { run: `rm broken-all && touch broken-build && ${FIX}` },
        { run: `rm broken-build && ${FIX}` },
      ],
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.sessions[2].prompt, /1 problem in build/);
    assert.doesNotMatch(r.sessions[2].prompt, /1 problem in all/);
  });

  test("a repair that changes something needs a reviewer again, and one that changes nothing doesn't", async (t) => {
    const { run, state } = setup(t);
    const plan = {
      1: [
        { run: `touch broken-all && ${COMMIT}` },
        { run: `rm broken-all && ${FIX}`, reviewer: null },
        { run: "true" },
      ],
      2: [
        { report: { status: "not done", summary: "Not sure. ".repeat(500) } },
        { run: "true", reviewer: null },
      ],
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.sessions[2].prompt, /No reviewer/);
    assert.doesNotMatch(r.sessions[2].prompt, /failed \(sh/);
    assert.deepEqual(
      state().milestones.map((m) => m.tries),
      [3, 2],
    );
    assert.match(r.stdout, /because The session says it isn't done: Not sure\./);
    for (const line of r.stdout.split("\n")) assert.ok(line.length < 250, "an event is one line");
  });

  test("a branch that was moved stays a problem until a repair puts it back", async (t) => {
    for (const [repairs, status] of [
      [[{ run: "true" }], 1],
      [[{ run: "true" }, { run: "git branch -f main $(cat .git/was)" }], 0],
    ]) {
      const { git, run } = setup(t);
      const moves = `git rev-parse main > .git/was && echo 1 > m1.txt && ${COMMIT} && git branch -f main HEAD`;
      const r = await run([SPEC], { plan: { 1: [{ run: moves }, ...repairs] } });
      assert.equal(r.status, status, r.stdout + r.stderr);
      assert.match(r.sessions[2].prompt, /main was at [0-9a-f]{40}/);
      assert.equal(git("log", "-1", "--format=%s", "main") === "base", status === 0);
    }
  });

  test("output with endless lines still fits in a repair, which is told that it's cut", async (t) => {
    const { run } = setup(t, {
      files: {
        "checks/all.sh":
          '[ -e broken-all ] || exit 0\nnode -e \'console.log("x".repeat(3e6)); console.log("the end")\'\nexit 1\n',
      },
    });
    const plan = { 1: [{ run: `touch broken-all && ${COMMIT}` }, { run: `rm broken-all && ${FIX}` }] };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.sessions[1].prompt, /…x+\n +the end\n/);
    assert.ok(r.sessions[1].prompt.length < 20_000);
  });

  // --- work that didn't make it ---
  test("keeps all the work of a failed milestone aside, and goes back to the last good one", async (t) => {
    const { app, git, run, state } = setup(t, { files: { "old.txt": "old\n", "gone.txt": "x\n" } });
    const base = git("rev-parse", "main");
    const half = [
      `touch broken-all && ${COMMIT}`,
      "echo staged > staged.txt && git add staged.txt",
      "echo changed > old.txt && rm gone.txt",
      "mkdir -p 'new folder' && echo new > 'new folder/é.txt'",
    ].join(" && ");
    // A project's own pre-commit check would refuse this work, and that may not lose it.
    git("config", "core.hooksPath", "../hooks");
    fs.mkdirSync(path.join(app, "../hooks"));
    fs.writeFileSync(path.join(app, "../hooks/pre-commit"), "#!/bin/sh\n[ ! -e staged.txt ]\n", {
      mode: 0o755,
    });
    const r = await run([SPEC, "--repairs", "1"], {
      plan: { 2: [{ run: half }, { run: "echo 2 > repair.txt" }] },
    });
    assert.equal(r.status, 1, r.stdout + r.stderr);

    const [first, second] = state().milestones;
    const side = `${BRANCH}-m2-failed`;
    assert.equal(git("symbolic-ref", "--short", "HEAD"), BRANCH);
    assert.equal(git("rev-parse", "HEAD"), first.to);
    assert.equal(git("status", "--porcelain"), "");
    assert.equal(git("rev-parse", "main"), base);
    assert.equal(fs.readFileSync(path.join(app, "old.txt"), "utf8"), "old\n");
    assert.ok(fs.existsSync(path.join(app, "m1.txt")), "the good milestone is still here");
    assert.ok(!fs.existsSync(path.join(app, "new folder/é.txt")));

    assert.equal(second.side, side);
    assert.equal(git("rev-parse", `${side}~2`), first.to);
    assert.equal(git("log", "-1", "--format=%s", `${side}~1`), "feat: milestone 1", "its own commit");
    assert.match(git("log", "-1", "--format=%s", side), /milestone 2.*uncommitted/);
    const kept = (f) => git("show", `${side}:${f}`);
    assert.deepEqual(
      [kept("staged.txt"), kept("old.txt"), kept("new folder/é.txt"), kept("repair.txt")],
      ["staged", "changed", "new", "2"],
      "from every try",
    );
    assert.equal(git("ls-tree", side, "gone.txt"), "");

    assert.match(
      r.stdout,
      new RegExp(`Its work is on the branch ${side}\\. ${BRANCH} is back at the last good milestone\\.`),
    );
  });

  test("work that was all committed is kept as it is", async (t) => {
    const { git, run } = setup(t);
    const r = await run([SPEC, "--repairs", "0"], { plan: { 1: { reviewer: null } } });
    assert.equal(r.status, 1);
    assert.equal(git("log", "-1", "--format=%s", FAILED), "feat: milestone 1");
    assert.equal(git("log", "-1", "--format=%s"), "docs(spec): start building 01-reading-list");
    assert.doesNotMatch(r.stdout, /make the change yourself|Put your answer/, "it isn't up to you");
  });

  test("a milestone that left nothing gets no side branch", async (t) => {
    const { git, run, state } = setup(t);
    const r = await run([SPEC], { plan: { 1: { run: "true" } } });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /The session made no commits here\.\n\nIt left no work on this branch\./);
    assert.equal(git("branch", "--list", `${BRANCH}-*`), "");
    assert.equal(state().milestones[0].side, undefined);
    assert.deepEqual(state().milestones[0].warnings, [], "nothing failed and then passed");
  });

  test("names a new branch when the work went there instead", async (t) => {
    const { git, run } = setup(t);
    const elsewhere = `git switch -qc mine && echo 1 > m1.txt && ${COMMIT} && git switch -q ${BRANCH}`;
    const r = await run([SPEC, "--repairs", "1"], { plan: { 1: [{ run: elsewhere }, { run: "true" }] } });
    assert.equal(r.status, 1);
    assert.match(r.sessions[1].prompt, /made no commits here\. New branches: mine\./);
    assert.match(
      r.stdout,
      /made no commits here\. New branches: mine\.[\s\S]*It left no work on this branch\./,
    );
    assert.equal(git("log", "-1", "--format=%s", "mine"), "feat: milestone 1");
  });

  test("never reuses a side branch that's there already", async (t) => {
    const { git, run } = setup(t);
    git("branch", FAILED);
    git("branch", `${FAILED}-2`);
    const r = await run([SPEC, "--repairs", "0"], { plan: { 1: { reviewer: null } } });
    assert.equal(r.status, 1);
    for (const mine of [FAILED, `${FAILED}-2`]) assert.equal(git("log", "-1", "--format=%s", mine), "base");
    assert.equal(git("log", "-1", "--format=%s", `${FAILED}-3`), "feat: milestone 1");
    assert.ok(r.stdout.includes(`on the branch ${FAILED}-3.`));
  });

  test("what Git can't keep is moved to the run's folder, never deleted", async (t) => {
    const { app, git, run, runFiles, write } = setup(t);
    write("test-results/yours.txt", "mine\n"); // ignored before the run
    const odd = [
      "printf 'test-results/\\ndata/\\n' > .gitignore && mkdir -p data/deep && echo 1 > data/deep/x.db",
      "ln -s x.db data/deep/y.db",
      "git init -q nested && echo 1 > nested/n && git -C nested add n",
      "git -C nested -c user.name=t -c user.email=t@example.com commit -qm n",
      `touch broken-all && git add .gitignore broken-all && git commit -qm "feat: milestone 1"`,
    ].join(" && ");
    const r = await run([SPEC, "--repairs", "0"], { plan: { 1: { run: odd } } });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.equal(git("status", "--porcelain"), "");
    const left = (f) => fs.readFileSync(path.join(runFiles, "left/m1", f), "utf8");
    assert.deepEqual([left("data/deep/x.db"), left("nested/n")], ["1\n", "1\n"]);
    assert.equal(fs.readlinkSync(path.join(runFiles, "left/m1/data/deep/y.db")), "x.db");
    assert.ok(fs.existsSync(path.join(runFiles, "left/m1/nested/.git")));
    assert.equal(fs.readFileSync(path.join(app, "test-results/yours.txt"), "utf8"), "mine\n");
    assert.match(
      r.stdout,
      /Git couldn't keep everything\. The rest is in \S+left\/m1: data\/deep\/x\.db, data\/deep\/y\.db, nested\/\./,
    );
  });

  test("files that were ignored before stay where they are, also when a session took them into Git", async (t) => {
    const { app, git, run, write } = setup(t, {
      files: { ".gitignore": "test-results/\nlocal/\n*.db\n", "cache/a.txt": "x\n" },
    });
    write("local/keys.txt", "mine\n");
    fs.chmodSync(path.join(app, "local/keys.txt"), 0o600);
    const odd = [" first.db", ":ev.db", "dev.db"]; // names that Git could read as a pattern, or that trim() breaks
    const rest = [...odd, "out/x.db", "cache/x.db"]; // the last one's folder isn't ignored as a whole yet
    for (const f of rest) write(f, "mine too\n");
    const takes = `printf 'test-results/\\nout/\\ncache/\\n' > .gitignore && git rm -q cache/a.txt && git add -f dev.db && git commit -qm x && echo 1 > new.txt`;
    const r = await run([SPEC, "--repairs", "0"], { plan: { 1: { run: takes } } });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.equal(fs.readFileSync(path.join(app, "local/keys.txt"), "utf8"), "mine\n");
    for (const f of rest) assert.equal(fs.readFileSync(path.join(app, f), "utf8"), "mine too\n");
    assert.ok(!fs.existsSync(path.join(app, "new.txt")), "what's new isn't one of those");
    assert.equal(git("status", "--porcelain"), "");
    assert.equal(fs.statSync(path.join(app, "local/keys.txt")).mode & 0o777, 0o600);
    assert.equal(
      git("ls-tree", "-r", "--name-only", FAILED, "local"),
      "",
      "the script itself never adds them",
    );
    assert.equal(git("show", `${FAILED}:new.txt`), "1");
    assert.match(
      r.stdout,
      /That branch has files that you had ignored: dev\.db\. Don't push it if it's private\./,
    );
  });

  test("a milestone that's done warns about files that you had ignored and are in Git now", async (t) => {
    const { run, state, write } = setup(t, { files: { ".gitignore": "test-results/\n.env\nlocal/\n" } });
    write(".env", "KEY=1\n");
    write("local/é.txt", "mine\n");
    const r = await run([SPEC], { plan: { 1: { run: `echo test-results/ > .gitignore && ${COMMIT}` } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(state().milestones[0].warnings, [
      "Files that you had ignored are in Git now: .env, local/é.txt. Don't push them if they're private.",
    ]);
  });

  test("keeps what a session stopped tracking, or put in the place of a file", async (t) => {
    const { app, git, run, runFiles } = setup(t, {
      files: {
        "books.json": "old\n",
        store: "a file\n",
        "Case.txt": "x\n",
        "deep/gone.txt": "x\n",
        "was/dir.txt": "x\n",
      },
    });
    const odd = [
      "git rm -q --cached books.json && echo new > books.json",
      "rm store && mkdir store && echo 1 > store/a.db",
      "git mv Case.txt case.txt && git rm -qr deep was && echo x > was",
      "printf 'test-results/\\nbooks.json\\n*.db\\n' > .gitignore && touch broken-all",
      COMMIT,
    ].join(" && ");
    const r = await run([SPEC, "--repairs", "0"], { plan: { 1: { run: odd } } });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    const left = (f) => fs.readFileSync(path.join(runFiles, "left/m1", f), "utf8");
    assert.deepEqual([left("books.json"), left("store/a.db")], ["new\n", "1\n"]);
    assert.match(r.stdout, /The rest is in \S+left\/m1: books\.json, store\./);
    assert.equal(git("status", "--porcelain"), "");
    assert.equal(fs.readFileSync(path.join(app, "store"), "utf8"), "a file\n");
  });

  test("leaves changes inside a submodule alone, and says that they're there", async (t) => {
    const { app, git, run } = setup(t);
    const sub = path.join(app, "../sub");
    const inSub = (...a) =>
      execFileSync("git", ["-C", sub, "-c", "user.name=t", "-c", "user.email=t@example.com", ...a]);
    fs.mkdirSync(sub);
    fs.writeFileSync(path.join(sub, "x"), "old\n");
    inSub("init", "-q");
    inSub("add", "x");
    inSub("commit", "-qm", "x");
    git("-c", "protocol.file.allow=always", "submodule", "--quiet", "add", sub, "sub");
    git("commit", "-qm", "sub");
    git("config", "submodule.recurse", "true");
    const r = await run([SPEC, "--repairs", "0"], {
      plan: { 1: { run: `echo 1 > m1.txt && echo new > sub/x && ${COMMIT}` } },
    });
    assert.equal(r.status, 1);
    assert.equal(fs.readFileSync(path.join(app, "sub/x"), "utf8"), "new\n");
    assert.match(r.stdout, /Still changed here: sub\./);
  });

  test("says where the work is when the folder can't be cleaned up", async (t) => {
    const { app, git, run } = setup(t);
    const stuck = path.join(app, "data");
    const odd = `echo data/ >> .gitignore && mkdir data && echo 1 > data/x && chmod 555 data && ${COMMIT}`;
    const plan = { 1: { run: odd, reviewer: null } };
    const r = await run([SPEC, "--repairs", "0"], { plan });
    fs.chmodSync(stuck, 0o755);
    assert.equal(r.status, 1);
    assert.match(
      r.stdout,
      /- No reviewer[\s\S]*Its work is on the branch \S+-m1-failed, but this folder couldn't be cleaned up: mv/,
    );
    assert.equal(git("log", "-1", "--format=%s", FAILED), "feat: milestone 1");
    assert.equal(fs.readFileSync(path.join(stuck, "x"), "utf8"), "1\n");
  });

  test("when the work can't be saved, nothing is put back", async (t) => {
    const { app, git, run } = setup(t);
    // Git refuses to add a repository without commits.
    const plan = {
      1: {
        run: `echo 1 > m1.txt && ${COMMIT} && echo half > half.txt && git init -q empty && echo 1 > empty/x`,
      },
    };
    const r = await run([SPEC, "--repairs", "0"], { plan });
    assert.equal(r.status, 1);
    assert.match(
      r.stdout,
      /- Something is left uncommitted[\s\S]*Its work couldn't be saved, so it's still here, on the branch and in this folder: git add failed/,
    );
    assert.equal(git("log", "-1", "--format=%s"), "feat: milestone 1");
    assert.equal(fs.readFileSync(path.join(app, "half.txt"), "utf8"), "half\n");
    assert.equal(git("branch", "--list", `${BRANCH}-*`), "");
  });

  test("stops, and puts nothing back, when the branch was switched during the checks", async (t) => {
    for (const broken of ["true", "false"]) {
      const { git, run, state } = setup(t, {
        files: { "checks/e2e.sh": `[ -e m1.txt ] || exit 0\ngit switch -q yours\n${broken}\n` },
      });
      git("branch", "yours");
      const r = await run([SPEC, "--repairs", "0"]);
      assert.equal(r.status, 1);
      assert.match(r.stdout, /This folder is on "yours" now/);
      assert.equal(state().milestones[0].status, "stopped");
      assert.equal(git("log", "-1", "--format=%s", "yours"), "base");
      assert.equal(git("log", "-1", "--format=%s", BRANCH), "feat: milestone 1");
      assert.equal(git("branch", "--list", `${BRANCH}-*`), "");
    }
  });

  // --- what a session may not change ---
  /** An app whose checks go through package.json, like the ones /bootstrap-project makes. */
  const GUARDED = {
    commands: {
      "All checks": "`npm run -s check`",
      Build:
        "`sh -c 'node --import ./checks/hook.mjs --test tests/app.test.mjs' && cd web && node scripts/built README.md`",
      "Test (browser/e2e)": "`npm --prefix e2e run -s e2e`",
    },
    files: {
      ".gitignore": "test-results/\n.claude/settings.local.json\n",
      "package.json": JSON.stringify({
        scripts: {
          // The first part is as if run-s were installed. A * on its own is no pattern for scripts.
          check:
            "echo run-s 'lint:*' '*' && echo concurrently npm:types && npm run -s lint:js && sh ./checks/all.sh src/main.ts --config=vitest.config.ts",
          types: "true",
          // What's after || never runs here, but it's followed all the same.
          "lint:js":
            "sh checks/lint.sh || A=1 ./checks/own.sh || bun run checks/bun.ts || node tests/run.mjs",
          "lint:css": "echo lint:css", // names itself
          dev: "node dev.mjs",
        },
      }),
      "checks/lint.sh": "exit 0\n",
      "checks/hook.mjs": "globalThis.names = ['test(\"x\", () => {})'];\n", // reads like a test
      "web/scripts/built.js": "process.exit(0);\n",
      "web/README.md": "x\n",
      "checks/own.sh": "exit 0\n",
      "checks/bun.ts": "export {};\n",
      "tests/run.mjs": "process.exit(0);\n",
      "src/main.ts": "export {};\n",
      "e2e/package.json": '{ "scripts": { "e2e": "sh ../checks/e2e.sh" } }',
      "vitest.config.ts": "export default {};\n",
      "packages/web/package.json": '{ "scripts": { "check": "sh run.sh" } }', // for `npm run check --workspaces`
      "packages/web/run.sh": "exit 0\n",
      "tests/app.test.mjs": 'import { test } from "node:test";\ntest("adds a book", () => {});\n',
      "tests/fixture/package.json": '{ "scripts": { "check": "true" } }',
      ".claude/hooks/git-guard.mjs": "// guard\n",
      ".claude/skills/build/SKILL.md": "Build it.\n",
      ".claude/agents/reviewer.md": "Review it.\n",
      ".codex/rules/git-guard.rules": "# rules\n",
      ".githooks/pre-commit": "#!/bin/sh\n",
    },
  };
  const script = (name, text) =>
    `node -e 'const p = JSON.parse(fs.readFileSync("package.json")); p.scripts["${name}"] = "${text}"; fs.writeFileSync("package.json", JSON.stringify(p))'`;
  for (const [what, change, named, uncommitted] of [
    ["the project's permissions", "echo {} > .claude/settings.json", ".claude/settings.json"],
    [
      "your own permissions, which Git ignores",
      "echo {} > .claude/settings.local.json",
      ".claude/settings.local.json",
    ],
    ["a hook, without a commit", null, ".claude/hooks/git-guard.mjs", "echo > .claude/hooks/git-guard.mjs"],
    [
      "a new skill, without a commit",
      null,
      ".claude/skills/y/SKILL.md",
      "mkdir .claude/skills/y && echo > .claude/skills/y/SKILL.md",
    ],
    [
      "the skills",
      "mkdir -p .claude/skills/x && echo x > .claude/skills/x/SKILL.md",
      ".claude/skills/x/SKILL.md",
    ],
    ["the reviewer", "rm .claude/agents/reviewer.md", ".claude/agents/reviewer.md"],
    ["the rules for another agent", "echo > .codex/rules/git-guard.rules", ".codex/rules/git-guard.rules"],
    ["the check before a commit", "echo > .githooks/pre-commit", ".githooks/pre-commit"],
    [
      "a command in AGENTS.md",
      "sed -i.bak 's/npm run -s check/true/' AGENTS.md && rm AGENTS.md.bak",
      "the Commands in AGENTS.md",
    ],
    ["AGENTS.md, by deleting it", "rm AGENTS.md", "the Commands in AGENTS.md"],
    ["a script that a check runs", script("lint:js", "true"), '"lint:js" in package.json'],
    ["a script that a check runs by pattern", script("lint:css", "false"), '"lint:css" in package.json'],
    ["what runs before a check", script("prelint:js", "true"), '"prelint:js" in package.json'],
    ["what runs after a check", script("postlint:js", "true"), '"postlint:js" in package.json'],
    ["a file that a check in a package runs", "echo > packages/web/run.sh", "packages/web/run.sh"],
    ["another agent's hooks", "mkdir .agents && echo {} > .agents/hooks.json", ".agents/hooks.json"],
    [
      "the check before a commit, with Husky",
      "mkdir .husky && echo > .husky/pre-commit",
      ".husky/pre-commit",
    ],
    ["a script that a check names as npm:", script("types", "false"), '"types" in package.json'],
    ["the package of the browser tests", "echo '{}' > e2e/package.json", '"e2e" in e2e/package.json'],
    ["a file that a check runs in a folder", "echo > web/scripts/built.js", "web/scripts/built.js"],
    ["a file that is a command itself", "echo > checks/own.sh", "checks/own.sh"],
    ["a file that Bun runs", "echo > checks/bun.ts", "checks/bun.ts"],
    ["a file in tests/ that runs them", "echo > tests/run.mjs", "tests/run.mjs"],
    ["a file that a check loads", "echo > checks/hook.mjs", "checks/hook.mjs"],
    ["package.json, by deleting it", "rm package.json", '"check" in package.json'],
    ["a file that a check runs", "echo exit 0 > checks/all.sh", "checks/all.sh"],
  ])
    test(`stops without a repair when a session changed ${what}`, async (t) => {
      const { git, run, state, ran } = setup(t, GUARDED);
      const plan = {
        1: { run: `echo 1 > m1.txt && ${change ? `${change} && ${COMMIT}` : `${COMMIT} && ${uncommitted}`}` },
      };
      const r = await run([SPEC], { plan });
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.equal(r.sessions.length, 1, "no repair, and no next milestone");
      const [m] = state().milestones;
      assert.equal(m.status, "failed");
      assert.equal(m.problems.length, 1);
      assert.ok(m.problems[0].startsWith(`It changed ${named}`), m.problems[0]);
      assert.match(r.stdout, /It isn't done:\n  - It changed [\s\S]*no repair/);
      assert.equal(ran().filter((c) => c === "all").length, 1, "nothing is run that it may have changed");

      assert.equal(git("status", "--porcelain"), "");
      assert.equal(git("rev-parse", "HEAD"), m.from);
      assert.equal(git("show", `${FAILED}:m1.txt`), "1");
      const kept = git("diff", "--name-only", BRANCH, FAILED).split("\n");
      const file = named.replace(/^.* in /, "");
      assert.equal(kept.includes(file), !what.includes("Git ignores"), `${kept}`);
    });

  test("says what's still changed after it stopped for a guard", async (t) => {
    const local = "echo {} > .claude/settings.local.json";
    for (const [change, said, not] of [
      [local, /Git ignores \.claude\/settings\.local\.json, so it's still changed/, /main was at/],
      [
        "echo {} > .claude/settings.json && git branch -f main HEAD",
        /main was at [0-9a-f]{40}/,
        /still changed/,
      ],
    ]) {
      const { run } = setup(t, GUARDED);
      const r = await run([SPEC], { plan: { 1: { run: `echo 1 > m1.txt && ${COMMIT} && ${change}` } } });
      assert.equal(r.status, 1);
      assert.match(r.stdout, said);
      assert.doesNotMatch(r.stdout, not);
    }
  });

  test("what isn't guarded may change: other scripts, other text, and a test that a check names", async (t) => {
    const { run, state } = setup(t, GUARDED);
    const changes = [
      script("dev", "node --watch dev.mjs"),
      script("seed", "node seed.mjs"),
      "echo '{}' > tests/fixture/package.json",
      "echo 'export default { a: 1 };' > vitest.config.ts",
      "echo 'export const a = 1;' > src/main.ts && echo y > web/README.md",
      "sed -i.bak -e 's/^## Commands$/## Commands\\n/' -e 's/not this one/another/' AGENTS.md && rm AGENTS.md.bak",
      "echo 'test(\"lists books\", () => {});' >> tests/app.test.mjs",
      "mkdir -p .claude-notes docs/.agents.d && echo x > .claude-notes/x && echo x > docs/.agents.d/x",
    ].join(" && ");
    const r = await run([SPEC], { plan: { 1: { run: `${changes} && ${COMMIT}` } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(
      state().milestones.map((m) => m.tries),
      [1, 1],
    );
  });

  test("a session is told what it may not change", async (t) => {
    const [{ args }] = (await setup(t).run()).sessions;
    assert.match(args[args.indexOf("--append-system-prompt") + 1], /\.claude\/[\s\S]*ends the run/);
  });

  // --- decisions ---
  /** Adds rows to the Decision log, like a session does: `#`, question, decision, decided by. */
  const decide = (...rows) =>
    `node -e 'const [, f, ...rows] = process.argv; fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace("\\n\\n## Open", () => "\\n" + rows.join("\\n") + "\\n\\n## Open"))' ${SPEC} ${rows.map((r) => `'${r}'`).join(" ")}`;

  test("a session that needs a decision stops the run without a repair, and the summary has its question", async (t) => {
    const { git, run, state, ran } = setup(t);
    const report = {
      status: "needs you",
      summary: "Half of it is there.",
      question: "Where are ratings kept?\u001b[2J",
      suggestion: "In a file of their own.",
    };
    const plan = {
      1: { run: `echo 1 > m1.txt && ${COMMIT} && echo half > half.txt`, report, reviewer: null },
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.equal(r.sessions.length, 1, "no repair, and no next milestone");
    const [m, next] = state().milestones;
    assert.deepEqual([m.status, next.status], ["needs you", "waiting"]);
    assert.deepEqual(m.problems, [
      "It needs a decision from you: Where are ratings kept?\n    It suggests: In a file of their own.",
    ]);
    assert.ok(r.stdout.includes(m.problems[0]), r.stdout);
    assert.match(
      r.stdout,
      /^Stopped at milestone 1, "Search"\.[\s\S]*Put your answer in the spec on main, not here, and commit it\. Then delete the branch build-spec\/01-reading-list and the folder \S+01-reading-list, and start again\./m,
    );
    assert.match(r.stdout, /\n  \? 1  Search\n  · 2  Mark/);
    assert.deepEqual(ran(), ["all", "build", "e2e"], "its work isn't checked: it isn't finished");

    assert.equal(git("status", "--porcelain"), "");
    assert.equal(git("rev-parse", "HEAD"), m.from);
    assert.equal(m.side, FAILED);
    assert.deepEqual([git("show", `${FAILED}:m1.txt`), git("show", `${FAILED}:half.txt`)], ["1", "half"]);

    const { args } = r.sessions[0];
    const schema = JSON.parse(args[args.indexOf("--json-schema") + 1]);
    assert.ok(schema.properties.status.enum.includes("needs you"));
    for (const key of ["question", "suggestion"]) assert.ok(schema.properties[key], key);
    assert.match(args[args.indexOf("--append-system-prompt") + 1], /data model[\s\S]*report "needs you"/);
  });

  test("a repair may need a decision too, and one without a question tells its summary", async (t) => {
    const { git, run, state } = setup(t);
    const asks = {
      run: "git branch -f main HEAD",
      report: { status: "needs you", summary: "Two rules clash." },
    };
    const r = await run([SPEC], { plan: { 1: [{ reviewer: null }, asks] } });
    assert.equal(r.status, 1);
    assert.equal(r.sessions.length, 2, "it had one more repair");
    const [m] = state().milestones;
    assert.equal(m.status, "needs you");
    assert.equal(m.problems[0], "It needs a decision from you: Two rules clash.");
    assert.match(m.problems[1], /main was at [0-9a-f]{40}/, "what else is wrong is told too");
    assert.equal(m.problems.length, 2);
    assert.match(r.stdout, /It isn't done after 1 repair:/);
    assert.equal(git("log", "-1", "--format=%s", FAILED), "feat: milestone 1");
  });

  test("an answer goes to the commit you started from when that wasn't a branch", async (t) => {
    const { git, run } = setup(t);
    git("switch", "-q", "--detach");
    const at = git("rev-parse", "--short", "HEAD");
    const r = await run([SPEC], { plan: { 1: { report: { status: "needs you", summary: "Hm?" } } } });
    assert.match(r.stdout, new RegExp(`Put your answer in the spec on ${at}, not here`));
  });

  test("a session that asks, but also changed what it may not change, has failed", async (t) => {
    const { run, state } = setup(t);
    const asks = { status: "needs you", summary: "x", question: "May I?" };
    const run1 = `echo {} > .claude/settings.json && ${COMMIT}`;
    const r = await run([SPEC], { plan: { 1: { run: run1, report: asks } } });
    assert.equal(r.status, 1);
    const [m] = state().milestones;
    assert.equal(m.status, "failed");
    assert.match(m.problems[0], /^It changed \.claude\/settings\.json/);
    assert.equal(m.problems[1], "It needs a decision from you: May I?");
    assert.doesNotMatch(r.stdout, /Put your answer/);
    assert.match(r.stdout, /If the milestone does need that, make the change yourself on main, not here/);
  });

  test("what it decided for you comes first in the summary, with what was in the log before left out", async (t) => {
    const { run, state } = setup(t);
    const plan = {
      1: { run: `${decide("| 2 | What does `a \\| b` find? | Both. | agent (unattended) |")} && ${COMMIT}` },
      2: {
        // Also renumbers and lines up what was there, and changes what you had decided.
        run: `sed -i.bak -e 's/^| 2 | /| 3   |   /' -e 's/| No. | user/| Yes. | user/' ${SPEC} && rm ${SPEC}.bak && ${decide("| 4 | Which order? | As added. | agent |")} && echo 2 > m2.txt && ${COMMIT}`,
      },
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(
      state().milestones.map((m) => m.decisions),
      [
        [{ question: "What does `a | b` find?", decision: "Both." }],
        [
          { question: "Do capitals matter?", decision: "Yes." },
          { question: "Which order?", decision: "As added." },
        ],
      ],
    );
    assert.match(
      r.stdout,
      /\nDone: all 2 milestones of \S+\n\nDecided for you, because the spec didn't settle it:\n  - Milestone 1: What does `a \| b` find\? Both\.\n  - Milestone 2: Do capitals matter\? Yes\.\n  - Milestone 2: Which order\? As added\.\n\n  ✓ 1  Search/,
    );
    assert.match(
      r.sessions[0].args.join(" "),
      /Decision log[\s\S]*"agent \(unattended\)" under "Decided by"/,
    );
  });

  test("a row in the log that isn't finished is shown as it is", async (t) => {
    const { run } = setup(t);
    const plan = { 1: { run: `${decide("| 2 | Which colour")} && ${COMMIT}` } };
    const r = await run([SPEC], { plan });
    assert.match(r.stdout, /\n  - Milestone 1: Which colour\n\n/);
  });

  test("a log that a session started itself counts from its first row", async (t) => {
    const { run, state } = setup(t, {
      files: { [SPEC]: spec().replace(/## Decision log[\s\S]*?(?=## Open)/, "") },
    });
    const log =
      "\n## Decision log\n\n| # | Question | Decision | Decided by |\n| - | - | - | - |\n| 1 | Which order? | As added. | agent (unattended) |";
    const r = await run([SPEC], { plan: { 1: { run: `cat >> ${SPEC} <<'END'\n${log}\nEND\n${COMMIT}` } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(state().milestones[0].decisions, [{ question: "Which order?", decision: "As added." }]);
  });

  test("a run that stopped has its decisions first too, also those of the milestone that isn't done", async (t) => {
    const { run } = setup(t);
    const one = `${decide("| 2 | An empty list? | Says so.\u001b[2J | agent (unattended) |")} && ${COMMIT}`;
    const two = decide("| 3 | Which order? | As added. | agent (unattended) |"); // and doesn't commit it
    const plan = { 1: { run: one }, 2: { run: `${two} && echo 2 > m2.txt`, reviewer: null } };
    const r = await run([SPEC, "--repairs", "0"], { plan });
    assert.equal(r.status, 1);
    assert.match(
      r.stdout,
      /\nStopped at milestone 2, "Mark a book as read"\.\n\nDecided for you, [^\n]+\n  - Milestone 1: An empty list\? Says so\.\n  - Milestone 2: Which order\? As added\.\n\nIt isn't done:/,
    );
  });

  // --- packages ---
  const approve = (names) => `- **Approved packages:** ${names}\n`;
  const rulesFor = ({ args }) =>
    args.slice(args.indexOf("--allowedTools") + 1, args.indexOf("--setting-sources")).slice(2); // after the project's
  test("a session may install the approved packages, each with a command of its own", async (t) => {
    const packages = approve("`zod`, @types/node (dev: only `tsc`, needs it), date-fns.");
    for (const [lockfile, add, dev] of [
      ["package-lock.json", "npm install", "-D"],
      ["pnpm-lock.yaml", "pnpm add", "-D"],
      ["yarn.lock", "yarn add", "-D"],
      ["bun.lock", "bun add", "-d"],
      ["bun.lockb", "bun add", "-d"],
      ["web/pnpm-lock.yaml", "pnpm add", "-D"],
      ["README.md", "npm install", "-D"],
    ]) {
      const { run } = setup(t, { packages, files: { [lockfile]: "x\n" } });
      const r = await run([SPEC, "--repairs", "0"], { plan: { 1: { reviewer: null } } });
      const [first] = r.sessions;
      const commands = ["zod", "@types/node", "date-fns"].flatMap((p) => [
        `${add} ${p}`,
        `${add} ${dev} ${p}`,
      ]);
      assert.deepEqual(
        rulesFor(first),
        commands.map((c) => `Bash(${c})`),
        "exact commands: a * would allow more names behind it",
      );
      const told = first.args[first.args.indexOf("--append-system-prompt") + 1];
      for (const c of commands) assert.ok(told.includes(`\`${c}\``), c);
    }
  });

  test("without approved packages, a session may install none and is told so", async (t) => {
    for (const packages of [
      "",
      approve("none"),
      approve("None. Node 22, like the `others`."),
      approve("none <!-- such as `zod` -->"),
      "<!--\n- Approved packages: zod\n-->\n",
      "Approved packages are what they are.\n",
    ]) {
      const { run } = setup(t, { packages });
      const r = await run([SPEC, "--repairs", "0"], { plan: { 1: { reviewer: null } } });
      assert.equal(r.sessions.length, 1, r.stderr);
      assert.deepEqual(rulesFor(r.sessions[0]), [], packages);
      assert.match(r.sessions[0].args.join(" "), /No packages are approved/);
    }
  });

  const PACKAGES = {
    packages: approve("zod, @scope/ok"),
    files: {
      "package.json": JSON.stringify({
        dependencies: {
          react: "^18.0.0",
          mine: "github:me/mine#v1",
          xlsx: "https://cdn.example.com/xlsx-0.20.2/xlsx-0.20.2.tgz",
        },
      }),
      "web/package.json": JSON.stringify({ name: "@app/web", devDependencies: { vite: "^7.0.0" } }),
    },
  };
  /** Sets one key in a package.json, which may be new. */
  const put = (f, key, value) =>
    `mkdir -p $(dirname ${f}) && node -e 'const [, f, key, value] = process.argv; const p = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : {}; Object.assign((p[key] ??= {}), JSON.parse(value)); fs.writeFileSync(f, JSON.stringify(p))' ${f} ${key} '${JSON.stringify(value)}'`;
  for (const [what, change, named] of [
    ["to package.json", put("package.json", "dependencies", { "left-pad": "1" }), "left-pad"],
    ["for development", put("web/package.json", "devDependencies", { "left-pad": "1" }), "left-pad"],
    ["as a peer", put("package.json", "peerDependencies", { "left-pad": "*" }), "left-pad"],
    ["as an optional one", put("package.json", "optionalDependencies", { "left-pad": "1" }), "left-pad"],
    ["in a new package.json", put("api/package.json", "dependencies", { "left-pad": "1" }), "left-pad"],
    [
      "under the name of an approved one",
      put("package.json", "dependencies", { zod: "npm:@evil/zod@4" }),
      "@evil/zod",
    ],
    [
      "from elsewhere, under an approved name",
      put("package.json", "dependencies", { zod: "github:evil/zod" }),
      "zod (github:evil/zod)",
    ],
    [
      "from elsewhere, in the place of one that was there",
      put("package.json", "dependencies", { react: "evil/react" }),
      "react (evil/react)",
    ],
    [
      "in the place of another",
      put("package.json", "overrides", { react: "npm:evil-react@1" }),
      "evil-react",
    ],
    [
      "deep in the place of another",
      put("package.json", "overrides", { vite: { react: "npm:evil-react@1" } }),
      "evil-react",
    ],
    [
      "with Yarn's resolutions",
      put("package.json", "resolutions", { react: "evil/react" }),
      "react (evil/react)",
    ],
    [
      "with pnpm's overrides",
      put("package.json", "pnpm", { overrides: { "vite>react": "npm:evil-react" } }),
      "evil-react",
    ],
    [
      "as a file here",
      put("package.json", "dependencies", { lib: "file:./lib-1.2.0.tgz" }),
      "lib (file:./lib-*.tgz)",
    ],
    [
      "from a folder that isn't in the project",
      put("web/package.json", "dependencies", { lib: "link:../../lib" }),
      "lib (link:../../lib)",
    ],
    [
      "next to approved ones",
      put("package.json", "dependencies", { zod: "4", "left-pad": "1", "is-odd": "3" }),
      "left-pad, is-odd",
    ],
  ])
    for (const [when, then] of [
      ["", `${COMMIT}`],
      [", without a commit", "true"],
    ])
      test(`stops without a repair when a session added a package ${what}${when}`, async (t) => {
        const { git, run, state, ran } = setup(t, PACKAGES);
        const r = await run([SPEC], {
          plan: { 1: { run: `echo 1 > m1.txt && ${COMMIT} && ${change} && ${then}` } },
        });
        assert.equal(r.status, 1, r.stdout + r.stderr);
        assert.equal(r.sessions.length, 1, "no repair, and no next milestone");
        const [m] = state().milestones;
        assert.equal(m.status, "failed");
        assert.equal(m.problems.length, 1);
        assert.ok(
          m.problems[0].startsWith(`It added packages that the spec doesn't approve: ${named}. `),
          m.problems[0],
        );
        const byName = 'name them under "Approved packages" in the spec';
        const byHand = "What has an address behind it can't be approved by name";
        assert.ok(m.problems[0].includes(byName) && m.problems[0].includes(byHand) === named.includes("("));
        assert.equal(ran().filter((c) => c === "all").length, 1, "nothing is run with it");
        assert.equal(git("rev-parse", "HEAD"), m.from);
        assert.equal(git("status", "--porcelain"), "");
        assert.notEqual(
          git("diff", "--name-only", BRANCH, FAILED),
          "m1.txt",
          "the change is on the side branch",
        );
      });

  test("approved packages may be added, and what was there may move or get another version", async (t) => {
    const { run, state } = setup(t, PACKAGES);
    const changes = [
      put("package.json", "dependencies", { zod: "^4.0.0", three: "npm:@scope/ok@1", react: "^19.0.0" }),
      put("package.json", "dependencies", { mine: "github:me/mine#v2", "@app/web": "file:./web" }),
      put("package.json", "dependencies", { xlsx: "https://cdn.example.com/xlsx-0.20.3/xlsx-0.20.3.tgz" }),
      put("package.json", "dependencies", { lib: "file:./packages/lib", lib2: "workspace:@app/lib@*" }),
      put("web/package.json", "dependencies", { lib3: "link:../packages/lib", "@app/plain": "^1.0.0" }),
      `mkdir plain && echo '{ "name": "@app/plain" }' > plain/package.json`,
      put("package.json", "devDependencies", { "@scope/ok": "npm:^1.0.0", react: "patch:react@18#x.patch" }),
      put("package.json", "overrides", { minimist: "^1.2.8", vite: { react: "$react", a: "$@scope/ok" } }),
      // Somebody else's: a project may not ignore this folder.
      put("node_modules/zod/package.json", "devDependencies", { rollup: "4" }),
      put("web/package.json", "dependencies", {
        react: "^19.0.0",
        "@app/ui": "workspace:*",
        zod: "catalog:",
      }),
      put("package.json", "devDependencies", { vite: "^8.0.0" }),
      'mkdir -p ui tests/fixtures/x && echo \'{ "name": "@app/ui" }\' > ui/package.json',
      put("tests/fixtures/x/package.json", "dependencies", { "left-pad": "1" }),
      COMMIT,
    ].join(" && ");
    const r = await run([SPEC], {
      plan: { 1: { run: changes }, 2: { run: `rm web/package.json && ${COMMIT}` } },
    });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(
      state().milestones.map((m) => m.tries),
      [1, 1],
    );
  });

  test("a package.json that nobody can read isn't done, and may be repaired", async (t) => {
    const { run } = setup(t, { files: { "old/package.json": "{{ a template }}\n" } });
    const breaks = `echo '{ "dependencies": { "left-pad": "1" }, }' > package.json && ${COMMIT}`;
    const mends = `echo '{}' > package.json && ${COMMIT}`;
    const r = await run([SPEC], { plan: { 1: [{ run: breaks }, { run: mends }] } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(
      r.sessions[1].prompt,
      /- Nobody can tell which packages this needs[^\n]*: package\.json\.\n/,
    );
  });

  test("a session can't approve a package itself", async (t) => {
    for (const [packages, change] of [
      [approve("zod"), `sed -i.bak 's/packages:.. zod/&, left-pad/' ${SPEC} && rm ${SPEC}.bak`],
      ["", `echo '- Approved packages: left-pad' >> ${SPEC}`],
    ]) {
      const { run, state } = setup(t, { packages });
      const r = await run([SPEC], { plan: { 1: { run: `${change} && ${COMMIT}` } } });
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.equal(r.sessions.length, 1);
      assert.match(state().milestones[0].problems[0], /^It changed the approved packages in docs\/specs\/01/);
    }
  });

  // --- refused commands ---
  test("lists what was refused, with the line that would allow it", async (t) => {
    const { run, state } = setup(t);
    // The reasons as Claude Code 2.1.354 gives them, seen on 2026-12-25. The lines were tried there too.
    const needs = (list) =>
      `This Bash command contains multiple operations. The following part${list.length > 1 ? "s require" : " requires"} approval: ${list.join(", ")}`;
    const bash = (command, why, error) => ({ input: { command }, why, error });
    const simple = "This command requires approval";
    const refused = [
      [bash("npm audit --json", simple), ["Bash(npm audit --json)"]],
      [
        bash("git log | npm run \"a|b\" -- 'c;d'", needs(["npm run \"a|b\" -- 'c;d'"])),
        ["Bash(npm run \"a|b\" -- 'c;d')"],
      ],
      [
        bash(
          "node x.mjs && ls; npx foo 2>&1 | perl -e 1 &> out",
          needs(["node x.mjs", "npx foo 2>&1", "perl -e 1 &> out"]),
        ),
        ["Bash(node x.mjs)", "Bash(npx foo 2>&1)", "Bash(perl -e 1 &> out)"],
      ],
      [bash("npm run a \\\n  --b", simple), ["Bash(npm run a \\\n  --b)"]],
      // The second part was allowed already.
      [bash("npm run dev && npm run d", needs(["npm run dev"])), ["Bash(npm run dev)"]],
      [
        bash('npx a "b, c" && npx d', needs(['npx a "b, c"', "npx d"])),
        ['Bash(npx a "b, c")', "Bash(npx d)"],
      ],
      [
        bash('npx a "$(ls | head)" | npx b', needs(['npx a "$(ls | head)"', "npx b"])),
        ['Bash(npx a "$(ls | head)" | npx b)'],
      ],
      [bash("git status && python3 - <<'E'\nprint(1)\nE", needs(["python3 - <<'E'\nprint(1)\nE"])), []],
      [bash("rm -f dist/*.map", simple), ["Bash(rm -f dist/*.map)"]],
      [
        bash("npm install left-pad 2>&1 | npx b", needs(["npm install left-pad 2>&1", "npx b"])),
        ["Bash(npx b)"],
      ],
      [bash("pnpm add -D zod@latest", simple), []],
      [bash("yarn add x", simple), []],
      [bash("bun i x", simple), []],
      [bash("if true; then npm i x; fi", simple), []],
      [bash("npm install 2>&1", simple), ["Bash(npm install 2>&1)"]],
      [bash("npm install --prefix web", simple), ["Bash(npm install --prefix web)"]],
      [
        {
          tool: "Skill",
          input: { skill: "release" },
          why: "Claude requested permissions to use Skill, but you haven't granted it yet.",
        },
        ["Skill(release)"],
      ],
      [
        {
          tool: "Skill",
          input: { skill: "ship", args: "now" },
          why: "Claude requested permissions to use Skill, but you haven't granted it yet.",
        },
        ["Skill(ship *)"],
      ],
      [
        {
          tool: "NotebookEdit",
          input: { notebook_path: "/tmp/x.ipynb" },
          why: "Claude requested permissions to write to /tmp/x.ipynb, but you haven't granted it yet. Path is outside allowed working directories",
        },
        ["Edit(//tmp/x.ipynb)"],
      ],
      [
        {
          tool: "CronCreate",
          input: { cron: "0 9 * * *" },
          why: "Claude requested permissions to use CronCreate, but you haven't granted it yet.",
        },
        [],
      ],
      [bash("for i in 1 2; do npm run y; done", simple), ["Bash(for i in 1 2; do npm run y; done)"]],
      [
        bash("ls && for i in 1; do npm run y; done", needs(["for i in 1; do npm run y; done"])),
        ["Bash(ls && for i in 1; do npm run y; done)"],
      ],
      [
        bash(
          "(cd web && npm run x)",
          "A group of commands in parentheses or braces can't be checked before it runs",
        ),
        [],
      ],
      [
        bash(
          "git push origin main",
          "Claude requested permissions to use Bash, but you haven't granted it yet.",
        ),
        [],
      ],
      [bash("cat .env", null, 'PreToolUse:Bash hook error: git-guard: "cat .env" prints a .env file.'), []],
      [bash("curl x", null, null), []],
      [bash("wget x", null, [{ type: "text", text: "no" }]), []],
      [
        {
          tool: "Read",
          input: { file_path: "/etc/hosts" },
          why: "Claude requested permissions to read from /etc/hosts, but you haven't granted it yet. Path is outside allowed working directories",
        },
        ["Read(//etc/hosts)"],
      ],
      [
        {
          tool: "Write",
          input: { file_path: "/tmp/x", content: "x" },
          why: "Claude requested permissions to write to /tmp/x, but you haven't granted it yet. Path is outside allowed working directories",
        },
        ["Edit(//tmp/x)"],
      ],
      [
        {
          tool: "Edit",
          input: { file_path: "/app/.claude/x" },
          why: "Claude requested permissions to edit /app/.claude/x which is a sensitive file.",
        },
        [],
      ],
      [
        {
          tool: "WebFetch",
          input: { url: "https://example.com/x" },
          why: "Claude requested permissions to use WebFetch, but you haven't granted it yet.",
        },
        ["WebFetch(domain:example.com)"],
      ],
      [
        {
          tool: "WebSearch",
          input: { query: "zod" },
          why: "Claude requested permissions to use WebSearch, but you haven't granted it yet.",
        },
        ["WebSearch"],
      ],
    ];
    const first = refused.map(([r]) => r);
    const plan = {
      1: [{ refused: first, reviewer: null }, { refused: [first[0], bash("npm run late", simple)] }],
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const [{ refused: found }, second] = state().milestones;
    assert.deepEqual(
      found.map((f) => f.lines),
      [...refused.map(([, lines]) => lines), ["Bash(npm run late)"]],
      "once, though it was refused in both tries",
    );
    assert.deepEqual(second.refused, []);

    const [, list] = /\n(Refused in milestone 1[\s\S]*)\n\nBranch:/.exec(r.stdout) ?? assert.fail(r.stdout);
    assert.match(
      list,
      /^Refused in milestone 1\. To allow one, add its line to "allow" in \.claude\/settings\.json:\n/,
    );
    assert.ok(list.includes('\n  npm audit --json\n      "Bash(npm audit --json)"\n'), list);
    assert.ok(list.includes(JSON.stringify("Bash(npm run \"a|b\" -- 'c;d')")), "ready to paste in JSON");
    assert.ok(list.includes(JSON.stringify("Bash(npm run a \\\n  --b)")));
    const no = (command, why, line = "No line allows this") =>
      assert.ok(list.includes(`\n  ${command}\n      ${line}: ${why}`), `${command}\n${list}`);
    no("(cd web && npm run x)", "A group of commands in parentheses", "No line is sure to allow this");
    no("git push origin main", "the project's settings or a hook want to ask you first");
    no("cat .env", 'PreToolUse:Bash hook error: git-guard: "cat .env" prints');
    for (const command of ["curl x", "wget x"]) no(command, "a hook or a rule forbids it");
    no(
      'CronCreate {"cron":"0 9 * * *"}',
      "Claude requested permissions to use CronCreate",
      "No line is sure to allow this",
    );
    const packages = '      A package has to be under "Approved packages" in the spec';
    assert.ok(list.includes(`\n  pnpm add -D zod@latest\n${packages}`), list);
    assert.ok(list.includes(`\n      "Bash(npx b)"\n${packages}`), "and the line for the rest");
    const wide = "      A * in a line stands for anything, so it allows more than this command.";
    assert.ok(list.includes(`\n      "Bash(rm -f dist/*.map)"\n${wide}\n`), list);
    assert.equal(list.split(wide).length, 2, "only there");
    assert.ok(list.includes('\n  Read /etc/hosts\n      "Read(//etc/hosts)"'), list);
    assert.ok(list.includes("\n  WebFetch https://example.com/x\n"), list);
    assert.ok(list.includes("\n  WebSearch zod\n"), list);
  });

  test("events that look different don't end a run", async (t) => {
    const { run, state } = setup(t);
    const odd = [
      { type: "user" },
      { type: "system", subtype: "permission_denied", tool_use_id: "t0" },
      {
        type: "result",
        structured_output: { status: "done", summary: "x" },
        permission_denials: [{ tool_use_id: "t0", tool_name: "New" }],
      },
    ];
    const r = await run([SPEC], { plan: { 1: { odd } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(state().milestones[0].refused, [
      { command: "New {}", lines: [], why: "No line allows this: a hook or a rule forbids it" },
    ]);
  });

  test("a refused script is one line in the summary, and whole in the run's own file", async (t) => {
    const { run, state } = setup(t);
    const command = `cat >> a.mjs <<'EOF'\n${"const a = 1;\n".repeat(20)}EOF\nnpm test`;
    const why = "A quote after an opening brace in this command can't be checked before it runs"; // seen too
    const r = await run([SPEC], { plan: { 1: { refused: [{ input: { command }, why }] } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(
      r.stdout,
      /\n  cat >> a\.mjs <<'EOF' const a = 1; [^\n]{50,70}…\n      No line is sure to allow this: A quote/,
    );
    assert.equal(state().milestones[0].refused[0].command, command);
  });

  test("a line that would never match again isn't suggested", async (t) => {
    const { run } = setup(t);
    const why = "This command requires approval";
    const refused = [180, 200].map((n) => ({ input: { command: `node -e "${"x".repeat(n)}"` }, why }));
    const r = await run([SPEC], { plan: { 1: { refused } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /\n {6}"Bash\(node -e \\"x{180}\\"\)"\n[^\n]*…\n {6}It's a whole script, so/);
  });

  test("a run that stopped lists what was refused too, and nothing in it can change the terminal", async (t) => {
    const { run } = setup(t);
    const command = "npm run \u001b[2J\u009b2Jx";
    const plan = {
      1: { reviewer: null, refused: [{ input: { command }, why: "This command requires approval" }] },
    };
    const r = await run([SPEC, "--repairs", "0"], { plan });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /✗ 1  Search[\s\S]*Refused in milestone 1\./);
    assert.doesNotMatch(r.stdout, /[\u001b\u009b]/);
    assert.match(r.stdout, /\n {6}"Bash\(npm run \\u001b\[2Jx\)"\n/);
  });

  // --- warnings: done, but someone should look ---
  test("warns when a check failed and then passed though nothing had changed", async (t) => {
    // The first run is the one before the run starts, the second one checks try 1.
    const flaky =
      "echo x >> test-results/n\n[ $(wc -l < test-results/n) -ne 2 ] || { echo flaky; exit 1; }\n";
    const nothing = { run: "true", reviewer: null };
    for (const [tries, warnings] of [
      [
        [{}, nothing],
        [/^Test \(browser\/e2e\) failed in try 1 and passed in try 2, though nothing had changed\./],
      ],
      // Still told when a later try finishes the milestone.
      [[{}, { ...nothing, report: { status: "not done", summary: "Hm." } }, {}], [/failed in try 1 and/]],
      [[{}, {}], []],
      [[{}, { run: "echo fixed > fix.txt" }, { run: FIX }], []], // fixed, but not committed at first
      // What the first try left in the way is gone, so something did change.
      [[{ run: `echo 1 > m1.txt && ${COMMIT} && echo x > stray` }, { run: "rm stray" }], []],
    ]) {
      const { run, state } = setup(t, { files: { "checks/e2e.sh": flaky } });
      const r = await run([SPEC], { plan: { 1: tries } });
      assert.equal(r.status, 0, r.stdout + r.stderr);
      const [m] = state().milestones;
      assert.equal(m.tries, tries.length);
      assert.equal(m.warnings.length, warnings.length, m.warnings.join("\n"));
      warnings.forEach((w, i) => assert.match(m.warnings[i], w));
      if (warnings.length)
        assert.match(r.stdout, /✓ 1  Search\n      ! Test \(browser\/e2e\) failed in try 1/);
    }
  });

  const heredoc = (f, text) => `mkdir -p ${path.dirname(f)} && cat > ${f} <<'END'\n${text}\nEND\n`;
  const js = (...lines) => ['import { test, it } from "vitest";', ...lines].join("\n");
  test("warns about tests that are gone, and not about ones that moved", async (t) => {
    const { run, state } = setup(t, {
      files: {
        "tests/app.test.ts": js(
          'test("adds a book", () => {});',
          "test('lists books', () => {});",
          "test(`shows \${n}`, () => {});",
          "it.each([1, 2])('rates %i', () => {});",
          'test("twice", () => {});',
          'test("twice", () => {});',
          'test("goes for good", { timeout: 1 }, () => {});',
          'expect(/x/.test("not a name")).toBe(true);',
          'test.describe("a group", () => {});',
          'test.step("a step", () => {});',
        ),
        "src/old.test.ts":
          'import { list } from "./list.ts";\n\ntest("imports a list", () => list("a,b"));\n',
        "tests/test_sync.py":
          "class TestSync:\n    async def test_syncs(self):\n        pass\n\n\ndef test_stays():\n    pass\n",
        "sync/sync_test.go": "func TestPull(t *testing.T) {}\nfunc TestPush(t *testing.T) {}\n",
        "tests/check.rs": "#[test]\nfn checks() {}\n",
        "tests/helper.ts": "export const a = 1;\nexport const b = 2;\n",
        "src/app.ts": 'button("removed", 1);\n',
        "src/unused.ts": "export {};\n",
      },
    });
    const change = [
      heredoc(
        "tests/app.test.ts",
        js(
          '// test("adds a book", () => {});',
          "test(`shows \${n}`, () => {});",
          "it.each([1, 2])('rates %i', () => {});",
          'test("twice", () => {});',
          'test("something new", () => {});',
          'test("something else", () => {});',
        ),
      ),
      heredoc("tests/lists.test.ts", js('test("lists books", () => {});')),
      heredoc("tests/test_sync.py", "def test_stays():\n    pass"),
      heredoc("sync/sync_test.go", "func TestPush(t *testing.T) {}"),
      `echo > src/app.ts && git rm -q src/old.test.ts src/unused.ts tests/check.rs && mkdir tests/lib && git mv tests/helper.ts tests/lib/ && ${COMMIT}`,
    ].join("");
    const r = await run([SPEC], { plan: { 1: { run: change } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const [first, second] = state().milestones;
    assert.equal(first.warnings.length, 2, first.warnings.join("\n"));
    const [names, files] = first.warnings;
    assert.match(names, /^Tests that are gone, or have another name: /);
    assert.deepEqual([...names.matchAll(/"([^"]+)"/g)].map(([, name]) => name).sort(), [
      "TestPull",
      "adds a book",
      "goes for good",
      "imports a list",
      "test_syncs",
      "twice",
    ]);
    assert.equal(files, "Test files that are gone: tests/check.rs.");
    assert.deepEqual(second.warnings, []);
  });

  test("warns about tests that are skipped now, or that keep others from running", async (t) => {
    const { run, state } = setup(t, {
      files: {
        "tests/app.test.ts": js(
          'test.skip("was skipped before", () => {});',
          'test("adds", () => {});',
          'test("lists", () => {});',
          'test("finds", () => {});',
        ),
        "tests/test_sync.py": "def test_syncs():\n    pass\n",
      },
    });
    const change =
      heredoc(
        "tests/app.test.ts",
        js(
          'test.skip("adds", () => {});',
          'test("lists", { skip: true }, () => {});',
          '  test.only("finds", () => {});',
          'test("pages", () => db.find({ skip: 10, only: false }));',
          'test("to do", () => add({ todo: "Buy milk" }));',
          'const card = { todo: "To do", only: "one" };',
          "outfit(1);",
          "chart.fit(1);",
        ),
      ) +
      heredoc(
        "tests/more.test.ts",
        js('test.skip("was skipped before", () => {});', 'xit("later", () => {});'),
      ) +
      heredoc("tests/test_sync.py", '@pytest.mark.skip(reason="slow")\ndef test_syncs():\n    pass') +
      heredoc("docs/tests.md", 'Use `test.skip("x")`.') +
      COMMIT;
    const others = {
      "a.test.js": [
        'it.todo("x");',
        "fdescribe('x', f);",
        'describe.skip.each([1])("x", f);',
        "  t.skip();",
        "  skip: !here,",
      ],
      "a_test.go": ['  t.Skip("x")'],
      "tests/a.rs": ["#[ignore]"],
      "tests/test_a.py": ['  self.skipTest("x")', '  pytest.skip("x")'],
      "ATest.java": ["  @Disabled"],
    };
    const more = Object.entries(others).map(([f, lines]) => heredoc(f, lines.join("\n")));
    const plan = { 1: { run: change }, 2: { run: more.join("") + COMMIT } };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const [{ warnings }, second] = state().milestones;
    for (const line of Object.values(others).flat())
      assert.ok(second.warnings[0].includes(line.trim()), `${line} in: ${second.warnings}`);
    assert.equal(warnings.length, 1, warnings.join("\n"));
    assert.equal(
      warnings[0],
      `Tests that are skipped now, or keep others from running: ${[
        'tests/app.test.ts: test.skip("adds", () => {});',
        'tests/app.test.ts: test("lists", { skip: true }, () => {});',
        'tests/app.test.ts: test.only("finds", () => {});',
        'tests/more.test.ts: xit("later", () => {});',
        'tests/test_sync.py: @pytest.mark.skip(reason="slow")',
      ].join(", ")}.`,
    );
  });

  test("warns when the settings of the checks changed", async (t) => {
    const { run, state } = setup(t, {
      packages: approve("a"),
      files: {
        "vitest.config.ts": "export default {};\n",
        "package.json": '{ "scripts": { "dev": "x" }, "jest": { "bail": 1 } }',
        "packages/a/package.json": '{ "type": "module" }',
        "tests/fixture/package.json": '{ "type": "module" }',
        "e2e/fixtures.ts": "export const strict = true;\n",
        "e2e/app.spec.ts": 'test("opens", () => {});\n',
      },
    });
    const change = [
      "echo 'export default { exclude: [1] };' > vitest.config.ts",
      "echo '{}' > tsconfig.test.json && echo 'packages: []' > pnpm-workspace.yaml",
      `echo '{ "scripts": {}, "jest": { "bail": 2 }, "dependencies": { "a": "1" } }' > package.json`,
      `echo '{ "type": "module", "devDependencies": { "a": "1" } }' > packages/a/package.json`,
      'mkdir packages/b && echo \'{ "type": "module" }\' > packages/b/package.json',
      "echo '{}' > tests/fixture/package.json",
      "echo > e2e/fixtures.ts && echo 'test(\"opens\", () => go());' > e2e/app.spec.ts && echo > e2e/new.ts",
      "echo x > README.md && echo x > .gitattributes && echo test-results > .gitignore",
      COMMIT,
    ].join(" && ");
    const others = [".eslintrc.json", ".npmrc", ".prettierignore", "Makefile", "api/pyproject.toml"].concat(
      ["biome.json", "conftest.py", "jest.setup.ts", "pytest.ini", "setup.cfg"], // in Git's order
    );
    const plan = {
      1: { run: change },
      2: { run: `mkdir api && for f in ${others.join(" ")}; do echo > $f; done && ${COMMIT}` },
    };
    const r = await run([SPEC], { plan });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.deepEqual(state().milestones[0].warnings, [
      'Settings and helpers that the checks may use have changed: e2e/fixtures.ts, pnpm-workspace.yaml, tests/fixture/package.json, tsconfig.test.json, vitest.config.ts, "jest" in package.json.',
    ]);
    assert.deepEqual(state().milestones[1].warnings, [
      `Settings and helpers that the checks may use have changed: ${others.join(", ")}.`,
    ]);
  });

  test("a warning names ten things at most, and nothing in it can change the terminal", async (t) => {
    const names = Array.from({ length: 12 }, (_, i) => `t${i}\u001b[2J`);
    const { run, state } = setup(t, {
      files: { "tests/app.test.ts": js(...names.map((n) => `test("${n}", () => {});`)) },
    });
    const r = await run([SPEC], { plan: { 1: { run: `echo > tests/app.test.ts && ${COMMIT}` } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(state().milestones[0].warnings[0], /"t0", "t1", [\s\S]*"t9" and 2 more\.$/);
  });

  test("a milestone that failed has its warnings too", async (t) => {
    const { run } = setup(t, { files: { "tests/app.test.ts": js('test("adds", () => {});') } });
    const plan = { 1: { run: `git rm -q tests/app.test.ts && ${COMMIT}`, reviewer: null } };
    const r = await run([SPEC, "--repairs", "0"], { plan });
    assert.equal(r.status, 1);
    assert.match(r.stdout, /✗ 1  Search\n      ! Tests that are gone, or have another name: "adds"\./);
  });

  // --- sessions that hang, and stopping ---
  /** True once this process has ended, or false after 50 seconds. */
  const gone = (pid) =>
    until(() => {
      try {
        return !process.kill(pid, 0);
      } catch {
        return true;
      }
    }).catch(() => false);

  test("a session that gave its report but left something running is ended, with what it left", async (t) => {
    const r = await setup(t).run([SPEC], { plan: { 1: { background: true } } });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(r.sessions.length, 2);
    assert.ok(await gone(r.sessions[0].server), "the server it started is still there");
  });

  test("a session that's quiet for long, without a report, is left to work", async (t) => {
    const plan = { 1: { run: `sleep 1.5 && echo 1 > m1.txt && ${COMMIT}` } };
    const r = await setup(t).run([SPEC], { plan, BUILD_SPEC_MINUTE_MS: "50" });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(
      r.stdout,
      /milestone 1 of 2: still building, \d+0 min \(try 1\)\n[\s\S]*still building, \d+0 min \(try 1\)/,
    );
  });

  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
    test(`${signal} stops the session and what it started, and says where the run is`, async (t) => {
      const { run, runFiles, sessions, state } = setup(t);
      const ended = run([SPEC], { plan: { 1: { background: true, hangs: true } } });
      await until(() => sessions().length);
      ended.child.kill(signal);
      const r = await ended;
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.match(r.stdout, /Stopped at milestone 1, "Search"\. It was stopped from outside/);
      assert.equal(state().milestones[0].status, "stopped");
      assert.ok(await gone(r.sessions[0].pid), "the session");
      assert.ok(await gone(r.sessions[0].server), "the server it started");
      assert.ok(!fs.existsSync(path.join(runFiles, "../lock")));
    });

  test("stops the session even where there's no ps", async (t) => {
    const { app, bin, run, sessions } = setup(t);
    for (const c of ["git", "mkdir", "sleep", "sh"])
      fs.symlinkSync(
        execFileSync("sh", ["-c", `command -v ${c}`], { encoding: "utf8" }).trim(),
        path.join(bin, c),
      );
    fs.symlinkSync(process.execPath, path.join(bin, "node"));
    // The stand-in itself asks ps for its group, so it gets one that only knows that question.
    fs.writeFileSync(path.join(bin, "ps"), '#!/bin/sh\n[ "$1" = "-o" ] && echo 1\n', { mode: 0o755 });
    const ended = run([SPEC], { plan: { 1: { hangs: true } }, PATH: bin });
    await until(() => sessions().length);
    fs.rmSync(path.join(bin, "ps"));
    ended.child.kill("SIGTERM");
    const r = await ended;
    assert.equal(r.status, 1, r.stderr);
    assert.ok(await gone(r.sessions[0].pid));
    assert.ok(fs.existsSync(app));
  });

  test("stopping it during the first checks stops those too, and nothing has started", async (t) => {
    const project = setup(t, {
      files: { "checks/all.sh": "mkdir -p test-results; sleep 60 &\necho $! > test-results/ran\nwait\n" },
    });
    const before = snapshot(project);
    const ended = project.run();
    await until(() => project.ran()[0]);
    ended.child.kill("SIGINT");
    const r = await ended;
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Not started\. It was stopped/);
    unchanged(project, before, r);
    assert.ok(await gone(Number(project.ran()[0])), "the check's own process");
  });

  test("what you forbid yourself stays forbidden", async (t) => {
    const ignored = { ".gitignore": "test-results/\n.claude/settings.local.json\n" };
    const { env, run, write } = setup(t, { files: ignored });
    const rules = (...deny) => JSON.stringify({ permissions: { deny, allow: ["Bash(rm:*)"] } });
    write("../home/.claude/settings.json", rules("Read(~/.ssh/**)"));
    write(".claude/settings.local.json", rules("Bash(curl:*)"));
    assert.ok(fs.existsSync(path.join(env.HOME, ".claude/settings.json")));
    const [{ args }] = (await run()).sessions;
    const at = args.indexOf("--disallowedTools");
    assert.deepEqual(args.slice(at + 1, at + 3), ["Bash(curl:*)", "Read(~/.ssh/**)"]);
    assert.ok(!args.includes("Bash(rm:*)"), "what you allow yourself isn't allowed here");
  });

  test("uses the model you normally use, and --model changes it", async (t) => {
    const { app, env, run, write } = setup(t, {
      files: { ".gitignore": "test-results/\n.claude/settings.local.json\n" },
    });
    const model = async (args = [], more) => {
      for (const f of ["../seen.jsonl", ".git/build-spec"])
        fs.rmSync(path.join(app, f), { recursive: true, force: true });
      execFileSync("git", ["switch", "-q", "main"], { cwd: app });
      spawnSync("git", ["branch", "-qD", BRANCH], { cwd: app });
      const { sessions } = await run([SPEC, "--repairs", "0", ...args], {
        plan: { 1: { reviewer: null } },
        ...more,
      });
      const [{ args: seen }] = sessions;
      return seen.includes("--model") ? seen[seen.indexOf("--model") + 1] : null;
    };
    const settings = (folder, name) => {
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(path.join(folder, "settings.json"), JSON.stringify({ model: name }));
    };
    assert.equal(await model(), null);
    settings(path.join(env.HOME, ".claude"), "yours");
    assert.equal(await model(), "yours");
    settings(path.join(app, "../config"), "configured");
    assert.equal(await model([], { CLAUDE_CONFIG_DIR: path.join(app, "../config") }), "configured");
    write(".claude/settings.local.json", '{ "model": "here" }');
    assert.equal(await model(), "here");
    assert.equal(await model([], { ANTHROPIC_MODEL: "from-env" }), "from-env");
    assert.equal(await model(["--model", "haiku"], { ANTHROPIC_MODEL: "from-env" }), "haiku");
  });
});
