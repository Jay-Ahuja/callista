// Tests for supporting more than one coding agent: the generated files, and git-guard's answer in each agent's format.
// Run: node --test tests/template/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { CODEX_ALLOW, CODEX_PROMPT } from "../../.claude/hooks/codex-rules.mjs";

const ROOT = path.resolve(import.meta.dirname, "../..");
const SCRIPT = path.join(ROOT, "scripts/agent-files.mjs");
const HOOK = path.join(ROOT, ".claude/hooks/git-guard.mjs");

// --- generated files ---------------------------------------------------------------------------
const write = (root, files) => {
  for (const [f, c] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true });
    fs.writeFileSync(path.join(root, f), c);
  }
};
const read = (root, f) => fs.readFileSync(path.join(root, f), "utf8");
const has = (root, f) => fs.existsSync(path.join(root, f));
const generate = (root, ...args) =>
  spawnSync("node", [SCRIPT, "--app", root, ...args], { encoding: "utf8", cwd: os.tmpdir() });

function app() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "agent-files-"));
  write(root, {
    ".claude/skills/ship/SKILL.md":
      '---\nname: ship\ndescription: "Ship it: now"\nargument-hint: <what>\ndisable-model-invocation: true\n---\n\nShip: $ARGUMENTS (if empty, all).\n',
    ".claude/skills/ship/references/list.md": "a list with $ARGUMENTS\n",
    ".claude/skills/helper/SKILL.md":
      "---\nname: helper\ndescription: Helps.\nuser-invocable: false\n---\n\nHelp.\n",
    ".claude/agents/checker.md":
      '---\nname: checker\ndescription: Checks "things".\ntools: Read, Bash\n---\n\nCheck C:\\dir and """quotes""".\n',
  });
  return root;
}

test("writes each skill for Codex and Antigravity", () => {
  const root = app();
  assert.equal(generate(root).status, 0);
  const ship = read(root, ".agents/skills/ship/SKILL.md");
  assert.match(ship, /^---\nname: ship\ndescription: "Ship it: now"\n---\n/, "only fields every agent knows");
  assert.match(ship, /Generated from \.claude\/skills\/ship\/SKILL\.md/, "says where to edit");
  assert.ok(!ship.includes("$ARGUMENTS"), "only Claude Code fills in $ARGUMENTS");
  assert.match(
    ship,
    /Ship: \(the text typed after this skill's name, or the request you started it for\) \(if empty, all\)\./,
  );
  assert.equal(
    read(root, ".agents/skills/ship/references/list.md"),
    "a list with $ARGUMENTS\n",
    "copied as is",
  );
});

test("a skill only the user may start stays that way in Codex; a background skill has no command in Antigravity", () => {
  const root = app();
  generate(root);
  assert.match(
    read(root, ".agents/skills/ship/agents/openai.yaml"),
    /policy:\n {2}allow_implicit_invocation: false\n/,
  );
  assert.ok(!has(root, ".agents/skills/helper/agents/openai.yaml"));
  assert.match(read(root, ".agents/skills/helper/SKILL.md"), /\ndisable-slash-command: true\n---/);
  assert.ok(!read(root, ".agents/skills/ship/SKILL.md").includes("disable-slash-command"));
});

test("writes each subagent in both formats", () => {
  const root = app();
  generate(root);
  const toml = read(root, ".codex/agents/checker.toml");
  assert.match(toml, /^name = "checker"$/m);
  assert.match(toml, /^description = "Checks \\"things\\"\."$/m);
  assert.ok(toml.includes("developer_instructions = '''\nCheck C:\\dir and \"\"\"quotes\"\"\".\n'''"), toml);
  const md = read(root, ".agents/agents/checker.md");
  assert.match(md, /^---\nname: checker\n[\s\S]*mainAgent: false\n---\n/);
  assert.ok(
    !md.includes("tools: Read"),
    "Claude Code's tool names mean nothing to Antigravity, and can hang it",
  );
});

test("a quoted description is read as YAML before it's written as TOML", () => {
  const root = app();
  write(root, {
    ".claude/agents/a.md": '---\nname: a\ndescription: "Use it: \\"now\\""\n---\n\nA.\n',
    ".claude/agents/b.md": "---\nname: b\ndescription: 'It''s: b'\n---\n\nB.\n",
  });
  assert.equal(generate(root).status, 0);
  assert.match(read(root, ".codex/agents/a.toml"), /^description = "Use it: \\"now\\""$/m);
  assert.match(read(root, ".codex/agents/b.toml"), /^description = "It's: b"$/m);
});

test("stops, naming the file, when it can't be converted", () => {
  let root = app();
  write(root, { ".claude/agents/bad.md": "---\nname: bad\ndescription: Bad.\n---\n\nSay '''hi'''.\n" });
  let r = generate(root);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /\.claude\/agents\/bad\.md: ''' can't appear/);
  assert.ok(!has(root, ".codex"), "and writes nothing");

  root = app();
  write(root, { ".claude/skills/bad/SKILL.md": "No frontmatter.\n" });
  r = generate(root);
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /\.claude\/skills\/bad\/SKILL\.md: no --- frontmatter ---/);
  assert.ok(!has(root, ".agents"), "and writes nothing");
});

test("a skill's other files are updated and removed with it, though they carry no marker", () => {
  const root = app();
  generate(root);
  write(root, { ".claude/skills/ship/references/list.md": "a new list\n" });
  assert.equal(generate(root).status, 0);
  assert.equal(read(root, ".agents/skills/ship/references/list.md"), "a new list\n");
  fs.rmSync(path.join(root, ".claude/skills/ship/references"), { recursive: true });
  assert.equal(generate(root).status, 0);
  assert.ok(!has(root, ".agents/skills/ship/references"));
  assert.ok(has(root, ".agents/skills/ship/SKILL.md"));
});

test("--check writes nothing and names every stale, missing or leftover file", () => {
  const root = app();
  let r = generate(root, "--check");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /\.agents\/skills\/ship\/SKILL\.md: missing/);
  assert.ok(!has(root, ".agents"), "--check writes nothing");

  generate(root);
  assert.equal(generate(root, "--check").status, 0, "clean right after generating");

  fs.appendFileSync(path.join(root, ".claude/skills/ship/SKILL.md"), "More.\n");
  fs.rmSync(path.join(root, ".claude/skills/helper"), { recursive: true });
  r = generate(root, "--check");
  assert.equal(r.status, 1);
  assert.match(r.stderr, /\.agents\/skills\/ship\/SKILL\.md: out of date/);
  assert.match(r.stderr, /\.agents\/skills\/helper\/SKILL\.md: left over/);

  generate(root);
  assert.ok(!has(root, ".agents/skills/helper"), "a removed skill's copy goes too");
  assert.equal(generate(root, "--check").status, 0);
});

test("never touches a file it didn't write", () => {
  const root = app();
  write(root, {
    ".agents/skills/mine/SKILL.md": "---\nname: mine\ndescription: Mine.\n---\n\nMine.\n",
    ".codex/agents/mine.toml": 'name = "mine"\n',
    ".codex/rules/project.rules": "# mine\n",
    ".agents/skills/ship/SKILL.md": "---\nname: ship\ndescription: Hand written.\n---\n\nHand written.\n",
  });
  const r = generate(root);
  assert.equal(r.status, 1, "a clash is an error, not an overwrite");
  assert.match(r.stderr, /\.agents\/skills\/ship\/SKILL\.md: .*not generated/);
  assert.match(read(root, ".agents/skills/ship/SKILL.md"), /Hand written/);
  assert.match(read(root, ".agents/skills/mine/SKILL.md"), /Mine/);
  assert.equal(read(root, ".codex/agents/mine.toml"), 'name = "mine"\n');
  assert.equal(read(root, ".codex/rules/project.rules"), "# mine\n");
});

// Codex shows the model only skill names, and Antigravity can't stop a skill from being started, so this list is what
// they go by. Claude Code goes by the flag in each skill.
test("AGENTS.md lists exactly the skills only the user may start", () => {
  const agents = read(ROOT, "AGENTS.md");
  const line = agents.split("\n").find((l) => l.startsWith("- **Only the user starts**"));
  const listed = [...line.matchAll(/`\/([a-z-]+)`/g)].map((m) => m[1]).sort();
  const skills = fs.readdirSync(path.join(ROOT, ".claude/skills"));
  const field = (s, f) => new RegExp(`^${f}$`, "m").test(read(ROOT, `.claude/skills/${s}/SKILL.md`));
  assert.deepEqual(
    listed,
    skills.filter((s) => field(s, "disable-model-invocation: true")),
  );
  // Every other one is in the table (explain-code is for the user's own learning, grilling is used by other skills).
  const table = agents.split("\n").filter((l) => l.startsWith("|"));
  const routed = [...table.join("\n").matchAll(/`\/([a-z-]+)/g)].map((m) => m[1]);
  assert.deepEqual(
    [...new Set([...routed, "explain-code", "grilling"])].sort(),
    skills.filter((s) => !listed.includes(s)),
  );
});

test("this repo's generated files are up to date", () => {
  const r = generate(ROOT, "--check");
  assert.equal(r.status, 0, r.stderr);
});

// --- git-guard per agent -----------------------------------------------------------------------
const hook = (agent, input) => {
  const r = spawnSync("node", [HOOK, "--agent", agent], { input: JSON.stringify(input), encoding: "utf8" });
  assert.equal(r.status, 0);
  return r.stdout ? JSON.parse(r.stdout) : null;
};
// Codex and Antigravity inputs follow their hook docs, read 2026-12-24 (learn.chatgpt.com/docs/hooks,
// antigravity.google/docs/hooks). See the PR for which were also seen in a real session.
const codex = (command) =>
  hook("codex", {
    hook_event_name: "PreToolUse",
    turn_id: "1",
    tool_name: "Bash",
    tool_input: { command },
    cwd: "/w/app",
  })?.hookSpecificOutput;
const antigravity = (name, args) =>
  hook("antigravity", { hookEventName: "PreToolUse", toolCall: { id: "1", name, args }, cwd: "/w/app" });

test("Codex: blocks what must never run", () => {
  assert.equal(codex("git push --force").permissionDecision, "deny");
  assert.equal(codex("cat .env").permissionDecision, "deny");
  assert.equal(codex("git status"), undefined);
});

test("Codex: never answers ask, which it ignores and then runs the command", () => {
  const plain = [
    "git push",
    "git push origin main",
    "git reset --hard HEAD~1",
    "rm -rf dist",
    "gh pr merge 3",
  ];
  for (const c of plain) assert.equal(codex(c), undefined, `${c}: left to the approval rule`);
  const hidden = [
    "(git push)", // Codex applies its rules to these scripts as a whole, so no rule would match
    "git push > log.txt",
    "cd app && git push",
    "git -C app push",
    "git reset HEAD~1 --hard",
    "rm -rf *",
    "find . -delete",
    "bash -c 'git push'",
  ];
  for (const c of hidden) {
    const r = codex(c);
    assert.equal(r?.permissionDecision, "deny", c);
    assert.match(r.permissionDecisionReason, /plain command/, "says how to get the user asked");
  }
});

test("Codex: every rule has a plain command that reaches it, and the guard agrees it needs approval", () => {
  for (const { example } of CODEX_PROMPT) {
    assert.equal(codex(example), undefined, example);
    assert.equal(codex(`(${example})`)?.permissionDecision, "deny", `(${example})`);
  }
});

test("Codex: the real CLI reads the rules file and decides as intended", (t) => {
  const rules = path.join(ROOT, ".codex/rules/git-guard.rules");
  if (spawnSync("codex", ["--version"]).status !== 0) return t.skip("the codex CLI isn't installed");
  const decide = (cmd) => {
    const r = spawnSync("codex", ["execpolicy", "check", "--rules", rules, "--", ...cmd.split(" ")], {
      encoding: "utf8",
    });
    assert.equal(r.status, 0, r.stderr);
    return JSON.parse(r.stdout).decision;
  };
  for (const { example } of CODEX_PROMPT) assert.equal(decide(example), "prompt", example);
  for (const { example } of CODEX_ALLOW) assert.equal(decide(example), "allow", example);
  assert.equal(decide("git checkout main"), undefined);
  assert.equal(decide("rm file.txt"), undefined);
});

test("Antigravity: answers in its own format", () => {
  const run = (CommandLine) => antigravity("run_command", { CommandLine, WaitMsBeforeAsync: 5000 });
  assert.equal(run("git push --force").decision, "deny");
  assert.match(run("git push --force").reason, /^git-guard: /);
  assert.equal(run("git push").decision, "force_ask", "ask would be skipped by an earlier Always Allow");
  assert.equal(run("git status"), null);
  assert.equal(antigravity("read_file", { Path: "/w/app/.env.local" }).decision, "deny");
  assert.equal(antigravity("read_file", { Path: "/w/app/.env.example" }), null);
});

// Seen with codex-cli 0.180.0 on 2026-12-24, `rm -rf dist` in a trusted folder. Without this setting, on a machine whose
// own config didn't set it either, an interactive session showed "Reviewing approval request" and deleted the folder
// without asking, and so did `codex exec`. With it, the session asked, and `codex exec` answered "approval request failed".
test("Codex: approvals go to a person, not to another model", () => {
  assert.match(read(ROOT, ".codex/config.toml"), /^approvals_reviewer = "user"$/m);
});

// What happens with the same command in each agent. In Claude Code a merge is settings.json's to ask about, so that the
// opt-in in docs/guardrails.md (merge without asking) can turn it off there.
test("the same commands need approval in every agent", () => {
  const settings = JSON.parse(read(ROOT, ".claude/settings.json")).permissions.ask;
  const claude = (command) => {
    const byHook = hook("claude", { tool_name: "Bash", tool_input: { command }, cwd: "/w/app" });
    const bySettings = settings.includes(`Bash(${command.split(" ", 2).join(" ")}:*)`);
    return byHook?.hookSpecificOutput.permissionDecision ?? (bySettings ? "ask" : "none");
  };
  const inCodex = (command) => {
    const words = command.split(" ");
    const byRule = CODEX_PROMPT.some(({ pattern }) => pattern.every((w, i) => words[i] === w));
    return codex(command)?.permissionDecision ?? (byRule ? "ask" : "none");
  };
  const inAntigravity = (CommandLine) =>
    antigravity("run_command", { CommandLine })?.decision.replace("force_ask", "ask") ?? "none";
  const same = (command, want) =>
    assert.deepEqual(
      { claude: claude(command), codex: inCodex(command), antigravity: inAntigravity(command) },
      { claude: want, codex: want, antigravity: want },
      command,
    );
  for (const { example } of CODEX_PROMPT) same(example, "ask");
  same("git update-ref refs/heads/feature abc123", "ask"); // named here too, so dropping its Codex rule can't pass
  for (const c of [
    "git push --force",
    "git commit --no-verify -m x",
    "cat .env",
    "rm -rf .git",
    "git update-ref -d refs/heads/old",
  ])
    same(c, "deny");
  for (const c of ["git status", "npm test", "vercel", "npm run build", "git switch main"]) same(c, "none");
});

test("a skill only the user may start says so at the top, for an agent that opens the file itself", () => {
  for (const s of fs.readdirSync(path.join(ROOT, ".claude/skills"))) {
    const text = read(ROOT, `.claude/skills/${s}/SKILL.md`);
    const userOnly = /^disable-model-invocation: true$/m.test(text);
    assert.equal(/\n---\n\n\*\*Only the user starts this skill\.\*\*/.test(text), userOnly, s);
  }
});

test("every agent's config runs the guard with its own name", () => {
  const codexConfig = JSON.parse(read(ROOT, ".codex/hooks.json"));
  const [group] = codexConfig.hooks.PreToolUse;
  assert.equal(group.matcher, "Bash");
  assert.match(group.hooks[0].command, /\.claude\/hooks\/git-guard\.mjs" --agent codex$/);
  const [ag] = JSON.parse(read(ROOT, ".agents/hooks.json"))["git-guard"].PreToolUse;
  assert.ok(
    new RegExp(`^(${ag.matcher})$`).test("run_command") && new RegExp(`^(${ag.matcher})$`).test("read_file"),
  );
  assert.match(ag.hooks[0].command, /\.claude\/hooks\/git-guard\.mjs --agent antigravity$/);
});
