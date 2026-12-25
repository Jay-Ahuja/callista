#!/usr/bin/env node
// Builds every milestone of an approved spec while nobody is watching.
//
//   node scripts/build-spec.mjs docs/specs/01-reading-list.md [--model <name>]
//
// It makes a branch, and starts a new Claude Code session for each milestone that runs /build. A session saying it's
// done isn't enough: the script runs the checks itself, and looks at the commits and at the session's record. It stops
// at the first milestone that isn't done. It never pushes or merges, and leaves the branch you were on alone.
// Its own files are in the project's Git folder, under build-spec/.
//
// Exits 0 when the whole spec is built, 1 when it stopped or didn't start, 2 when the command was wrong.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs, stripVTControlCharacters } from "node:util";

const MINUTE = Number(process.env.BUILD_SPEC_MINUTE_MS ?? 60_000); // the tests make it shorter
const AGENT = "claude";

// --- what the script says, and how it stops ---
let state; // the run, from the moment its branch exists
const say = (text) => console.log(`${new Date().toTimeString().slice(0, 5)}  ${text}`);
/** What an agent or a check printed: nothing in it may move the cursor or change colours here. */
const quote = (text, indent = "    ") => {
  const plain = stripVTControlCharacters(text).replace(/[^\P{Cc}\t\n]/gu, ""); // no control characters but these two
  return plain.trim().split("\n").slice(-40).join(`\n${indent}`);
};
function stop(why) {
  if (!state) {
    console.error(`Not started. ${why}`);
    process.exit(1);
  }
  state.stopped = why;
  const at = state.milestones.find((m) => m.status !== "done");
  if (at?.status === "building") at.status = "stopped";
  save();
  console.log(`\nStopped${at ? ` at milestone ${at.number}, "${at.title}"` : ""}. ${why}\n`);
  summary();
  process.exit(1);
}
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"])
  process.on(signal, () => stop("It was stopped from outside."));
process.on("uncaughtException", (e) => stop(e.message));

// --- the project and the spec ---
const git = (...args) => {
  const r = spawnSync("git", args, { cwd: project, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.status !== 0) throw new Error(`git ${args[0]} failed: ${(r.stderr || r.stdout).trim()}`);
  return r.stdout.trim();
};
const usage = (why) => {
  console.error(`${why}\nUsage: node scripts/build-spec.mjs <spec> [--model <name>]`);
  process.exit(2);
};
let project = process.cwd();
project = git("rev-parse", "--show-toplevel");
let flags;
let given;
try {
  ({ values: flags, positionals: given } = parseArgs({
    allowPositionals: true,
    options: { model: { type: "string" } },
  }));
} catch (e) {
  usage(e.message);
}
if (given.length !== 1) usage(given.length ? "One spec at a time." : "Which spec? Name its file.");
if (!fs.statSync(given[0], { throwIfNoEntry: false })?.isFile()) usage(`${given[0]} isn't a file.`);
const spec = path.relative(project, fs.realpathSync(given[0])).split(path.sep).join("/");
if (spawnSync("git", ["ls-files", "--error-unmatch", "--", spec], { cwd: project }).status !== 0)
  usage(`${given[0]} isn't in this project's commits.`);
const name = path.basename(spec, ".md");
const branch = `build-spec/${name}`;
const folder = path.join(git("rev-parse", "--absolute-git-dir"), "build-spec", name);
const file = (...parts) => path.join(folder, ...parts);
const read = (f) => fs.readFileSync(path.join(project, f), "utf8");
const readJson = (f) => {
  try {
    return JSON.parse(fs.readFileSync(f, "utf8"));
  } catch (e) {
    throw new Error(`Can't read ${path.relative(project, f)}: ${e.message}`);
  }
};
const save = () => fs.writeFileSync(file("state.json"), JSON.stringify(state, null, 2));

/** The lines under a `## heading`, as { line, text }, without what's in comments. */
function section(markdown, heading) {
  const shown = markdown.replace(/<!--[\s\S]*?-->/g, (comment) => comment.replace(/.+/g, "")); // the lines still count
  const lines = shown.split("\n").map((text, i) => ({ line: i + 1, text: text.trim() }));
  const start = lines.findIndex((l) => l.text.toLowerCase() === `## ${heading.toLowerCase()}`);
  if (start < 0) return [];
  const end = lines.findIndex((l, i) => i > start && l.text.startsWith("## "));
  return lines.slice(start + 1, end < 0 ? undefined : end);
}

/** The rows of the milestones table, or stop: a row that's skipped would be a milestone nobody notices is missing. */
function milestones(markdown) {
  let inTable = false; // up to the next empty line, however a row is written
  const [header, , ...rows] = section(markdown, "Milestones")
    .filter(({ text }) => (inTable = text !== "" && (inTable || text.startsWith("|"))))
    .map((l) => ({
      ...l,
      cells: l.text
        .replace(/^\|/, "")
        .split(/(?<!\\)\|/) // a \| is part of the text
        .map((cell) => cell.trim().replaceAll("\\|", "|")),
    }));
  const unreadable = ({ line, text }, why) =>
    stop(`Can't read the milestones: ${spec}:${line} ${why}\n  ${text}`);
  if (!header) stop(`${spec} has no table under "## Milestones". /interview writes one.`);
  if (header.cells[0] !== "#" || header.cells[1] !== "Step")
    unreadable(header, 'should start with "| # | Step |".');
  if (!rows.length)
    stop(`${spec} has no milestones in the table under "## Milestones". /interview writes them.`);
  return rows.map((row, i) => {
    const [number, step] = row.cells;
    if (!row.text.startsWith("|")) unreadable(row, "should start with a |.");
    if (number.replace("‖", "").trim() !== String(i + 1)) unreadable(row, `should be number ${i + 1}.`);
    if (!step) unreadable(row, "has no step.");
    const title = /^\*\*(.+?)\*\*/.exec(step)?.[1] ?? step;
    return { number: i + 1, title: title.replace(/\.$/, "") };
  });
}

/** What's still listed under "Open questions". A parked one counts too: its default has to be a decision first. */
const openQuestions = (markdown) =>
  section(markdown, "Open questions")
    .map((l) => l.text)
    .filter((text) => !/^([-*]?|[-*]? *None\.?|Empty when the spec is approved\..*)$/.test(text));

function setStatus(status, message) {
  const text = read(spec);
  const changed = text.replace(/^Status: *\w+/m, `Status: ${status}`);
  if (changed === text) return; // it says so already
  const dirty = git("status", "--porcelain", "--", spec);
  fs.writeFileSync(path.join(project, spec), changed);
  if (dirty) return; // a session left more in this file than the status, and that isn't ours to commit
  git("commit", "--quiet", "-m", message, "--", spec);
}

// --- running things ---
// Sessions and checks get none of the variables of a session you're in now, except the ones that say how you sign in.
const env = { ...process.env };
if (env.CLAUDECODE)
  for (const k of Object.keys(env))
    if (/^CLAUDE/.test(k) && !/^CLAUDE_(CONFIG_DIR|CODE_USE_\w+|CODE_OAUTH_TOKEN)$/.test(k)) delete env[k];

let child; // what's running now
/**
 * Runs a command in the project with its output in files, so nothing it leaves running can hold us up by keeping a pipe
 * open. Returns its exit code.
 */
function start(command, args, { out, err, shell = false, tick }) {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const fds = [out, err].filter(Boolean).map((f) => fs.openSync(f, "w"));
  child = spawn(command, args, {
    cwd: project,
    env,
    shell,
    detached: true, // Ctrl+C is for this script, which then ends the child itself
    stdio: ["ignore", fds[0], fds.at(-1)],
  });
  fds.forEach((fd) => fs.closeSync(fd));
  const timer = tick && setInterval(tick, MINUTE / 60);
  return new Promise((resolve) =>
    child.on("exit", (code) => {
      clearInterval(timer);
      child = undefined;
      resolve(code);
    }),
  );
}
/**
 * Ends what's running now and everything under it. Claude Code gives each command a process group of its own, so ending
 * one group would leave a dev server behind (seen in 2.1.354).
 */
function end() {
  if (!child) return;
  const all = spawnSync("ps", ["-A", "-o", "pid=,ppid="], { encoding: "utf8" })
    .stdout?.trim() // nothing where there's no ps: then at least the child itself is ended
    .split("\n")
    .map((line) => line.trim().split(/\s+/).map(Number));
  const pids = [child.pid];
  for (const pid of pids) pids.push(...(all ?? []).filter(([, parent]) => parent === pid).map(([p]) => p));
  for (const pid of pids)
    try {
      process.kill(pid, "SIGKILL");
    } catch {} // ended already
}
process.on("exit", end);

/** The checks the script runs itself. `commands` says "none" when a project doesn't have one. */
const CHECKS = ["All checks", "Build", "Test (browser/e2e)"];
async function runChecks(prefix) {
  const results = [];
  for (const name of CHECKS) {
    const command = commands[name];
    const out = file("logs", `${prefix}-${name.toLowerCase().replace(/\W+/g, "-")}.txt`);
    const ok = command && (await start(command, [], { out, shell: true })) === 0;
    results.push({ name, command, ok, ...(ok === false && { out }) });
  }
  return results;
}
/** What to tell about the checks that failed: the end of what they printed. */
const failures = (results) =>
  results
    .filter((c) => c.ok === false)
    .map((c) => `${c.name} failed (${c.command}):\n    ${quote(fs.readFileSync(c.out, "utf8"))}`);

/** Reads the commands from AGENTS.md. Done once, before a session could change them. */
function readCommands() {
  const lines = section(read("AGENTS.md"), "Commands").flatMap(({ text }) => {
    const [, label, value] = /^- (.+?): (.*)$/.exec(text) ?? [];
    return label ? [{ label, value }] : [];
  });
  const todo = lines.filter((l) => l.value.startsWith("`TODO`")).map((l) => l.label);
  if (todo.length)
    stop(`AGENTS.md still says TODO for: ${todo.join(", ")}. /bootstrap-project fills in the commands.`);
  return Object.fromEntries(
    CHECKS.map((label) => {
      const [value = "", another] = lines.filter((l) => l.label === label).map((l) => l.value);
      const [, command = null, rest = ""] = /^`([^`]+)`(.*)$/.exec(value) ?? [];
      // A second command would be one that never runs, and nobody would notice. Notes in (brackets) may have some.
      const clear = (command || /^none\b/i.test(value)) && !rest.replace(/\([^)]*\)/g, "").includes("`");
      if (!clear || another !== undefined)
        stop(
          `Under "## Commands", AGENTS.md needs one line "- ${label}: \`command\`" with one command, or "- ${label}: none".`,
        );
      return [label, command];
    }),
  );
}

// --- a session ---
const RULES = `You are one session of an unattended run: nobody is watching, and nobody can answer. Don't ask questions and don't wait for approval. Build only the milestone you're given, on the current branch, and don't start the next one. If you can't finish, or need a decision that only the user can make, don't guess: report "not done" and say what is missing. When a command is refused, don't look for a way around it. Leave the spec's Status line alone: the script that started you sets it. Before you report, wait for every subagent and stop everything you left running: the session ends with your report. Report "done" only when all of this is true: every acceptance criterion of the milestone is met, all checks pass, the reviewer subagent has finished and you fixed its blockers and should-fixes, the docs are updated, and everything is committed.`;
const REPORT = {
  type: "object",
  properties: {
    status: { type: "string", enum: ["done", "not done"] },
    summary: { type: "string", description: "One or two sentences. When it isn't done: what is missing." },
  },
  required: ["status", "summary"],
  additionalProperties: false,
};
async function session(m, at) {
  const log = file("logs", `m${m.number}-try${m.tries}.jsonl`);
  const err = log.replace(/jsonl$/, "stderr.txt");
  // Edits are allowed, and what the project allows; everything else is refused. Your own settings aren't loaded, since
  // they may allow more, but what they forbid is passed along. So is the project's allow list, which Claude Code ignores
  // until you trust the folder.
  const args = ["-p", `/build ${spec} milestone ${m.number}`, "--append-system-prompt", RULES]
    .concat("--output-format", "stream-json", "--verbose", "--json-schema", JSON.stringify(REPORT))
    .concat("--permission-mode", "acceptEdits", "--permission-prompts", "none")
    .concat(allowed.length ? ["--allowedTools", ...allowed] : [])
    .concat(forbidden.length ? ["--disallowedTools", ...forbidden] : []) // wins from --allowedTools (seen in 2.1.354)
    .concat("--setting-sources", "project", "--strict-mcp-config", "--no-session-persistence")
    .concat(model ? ["--model", model] : []);
  const begun = Date.now();
  let told = 0; // minutes
  let size = 0;
  let quietSince = begun;
  await start(AGENT, args, {
    out: log,
    err,
    tick() {
      const minutes = Math.floor((Date.now() - begun) / MINUTE);
      if (minutes >= told + 10) {
        told = minutes - (minutes % 10);
        say(`${at} still building, ${told} min (try ${m.tries})`);
      }
      // After its report, Claude Code keeps running for as long as a command it left in the background (seen in 2.1.354).
      const now = fs.statSync(log).size;
      if (now !== size) [size, quietSince] = [now, Date.now()];
      else if (Date.now() - quietSince > MINUTE && readRecord(log).over) end();
    },
  });
  const record = readRecord(log);
  if (!record.report)
    record.error = quote([record.error, fs.readFileSync(err, "utf8")].filter(Boolean).join("\n"));
  return record;
}

/** What the record of a session shows. The shapes were seen in Claude Code 2.1.354 on 2026-12-25. */
function readRecord(log) {
  const record = { reviewed: false };
  const reviewers = new Set();
  for (const line of fs.readFileSync(log, "utf8").split("\n")) {
    let e;
    try {
      e = JSON.parse(line);
    } catch {
      continue; // empty, or cut off when the session was ended
    }
    record.over = e.type === "result";
    if (e.type === "result") [record.report, record.error] = [e.structured_output, e.result];
    if (e.type !== "system") continue;
    if (e.subtype === "init") record.model = e.model;
    if (e.subtype === "task_started" && e.subagent_type === "reviewer") reviewers.add(e.task_id);
    if (e.subtype === "task_notification" && e.status === "completed" && reviewers.has(e.task_id))
      record.reviewed = true;
  }
  return record;
}

/** Everything that keeps a milestone from being done. A session saying it's done is only the first of it. */
async function check(m, record, others) {
  const problems = [];
  if (!record.report) problems.push(`The session ended without a report. ${record.error}`);
  else if (record.report.status !== "done")
    problems.push(`The session says it isn't done: ${quote(record.report.summary)}`);
  if (spawnSync("git", ["merge-base", "--is-ancestor", m.from, m.to], { cwd: project }).status !== 0)
    problems.push("The session rewrote commits that were there before it.");
  else if (m.from === m.to) problems.push("The session made no commits.");
  const moved = movedBranches(others);
  if (moved) problems.push(moved);
  if (!record.reviewed) problems.push("No reviewer finished in this session.");
  m.checks = await runChecks(`m${m.number}-try${m.tries}`);
  problems.push(...failures(m.checks));
  // After the checks: what they leave behind would be in the next session's way too.
  if (uncommitted())
    problems.push(`Something is left uncommitted:\n    ${uncommitted().replaceAll("\n", "\n    ")}`);
  return problems;
}

/** Every local branch but the run's: its commit, and whether it's checked out in another worktree. */
const branches = () =>
  new Map(
    git("for-each-ref", "--format=%(refname:lstrip=2) %(objectname) %(worktreepath)", "refs/heads")
      .split("\n")
      .map((line) => /^(\S+) (\S+) ?(.*)$/.exec(line).slice(1))
      .filter(([name]) => name !== branch)
      .map(([name, commit, at]) => [name, { commit, elsewhere: at !== "" && at !== project }]),
  );
/** A session may only touch the run's branch. In another worktree someone else may be at work, so those don't count. */
function movedBranches(before) {
  const now = branches();
  const moved = [...before].filter(
    ([name, was]) => !was.elsewhere && !now.get(name)?.elsewhere && now.get(name)?.commit !== was.commit,
  );
  const were = moved.map(([name, { commit }]) => `\n    ${name} was at ${commit}`).join("");
  return were && `The session moved or deleted branches that aren't this run's:${were}`;
}

// --- the run ---
const uncommitted = (...more) => git("status", "--porcelain", "--untracked-files=normal", ...more);
const ignored = () =>
  uncommitted("--ignored")
    .split("\n")
    .flatMap((line) => (line.startsWith("!! ") ? [line.slice(3)] : []));
function summary() {
  const mark = (m) => ({ done: "✓", waiting: "·" })[m.status] ?? "✗";
  for (const m of state.milestones)
    console.log([`  ${mark(m)} ${m.number}  ${m.title}`, ...(m.warnings ?? [])].join("\n      ! "));
  const missing = CHECKS.filter((c) => !commands[c]);
  if (missing.length) console.log(`\nThis project has no: ${missing.join(", ")}. Nothing was checked there.`);
  console.log(`\nBranch: ${branch}\nSessions and check output: ${file("logs")}`);
}

/** Your own settings, which sessions don't load: the model you normally use, and what you forbid. */
function yourSettings() {
  const home = env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), ".claude");
  const [local, shared, yours] = [
    ".claude/settings.local.json",
    ".claude/settings.json",
    path.join(home, "settings.json"),
  ].map((f) => (fs.existsSync(path.resolve(project, f)) ? readJson(path.resolve(project, f)) : {}));
  return {
    model: env.ANTHROPIC_MODEL ?? local.model ?? shared.model ?? yours.model,
    forbidden: [local, yours].flatMap((settings) => settings.permissions?.deny ?? []),
  };
}

// Start conditions. Nothing in the project changes until all of them hold.

// One run at a time in this folder, whichever spec it builds: they'd share the same files. This comes first, because a
// run that's going looks like one that was cut off, and its work like changes to clean up.
const lock = path.join(folder, "../lock");
const alive = (pid) => {
  try {
    return process.kill(pid, 0);
  } catch (e) {
    return e.code === "EPERM"; // it's there, but belongs to someone else
  }
};
fs.mkdirSync(path.dirname(lock), { recursive: true });
const holder = fs.existsSync(lock) && Number(fs.readFileSync(lock, "utf8"));
if (holder && alive(holder)) stop(`Another run is going in this folder (process ${holder}).`);
fs.writeFileSync(lock, String(process.pid));
process.on("exit", () => fs.rmSync(lock, { force: true }));

if (fs.existsSync(file("state.json"))) {
  const earlier = readJson(file("state.json"));
  const at = earlier.milestones.find((m) => m.status !== "done");
  if (earlier.stopped)
    stop(
      `An earlier run of this spec stopped${at ? ` at milestone ${at.number}` : ""}: ${earlier.stopped}\nIt can't be continued yet. To start over, delete the branch ${branch} and the folder ${folder}.`,
    );
  const titles = (milestones) => JSON.stringify(milestones.map((m) => m.title));
  if (titles(earlier.milestones) !== titles(milestones(read(spec))))
    stop(
      `A run has built this spec, but its milestones have changed since. Put new work in a spec of its own with /interview. To build all of this one again, delete the branch ${branch} and the folder ${folder}.`,
    );
  console.log(`${spec} is already built, on the branch ${branch}.`);
  process.exit(0);
}
const status = /^Status: *(\w+)/m.exec(read(spec))?.[1];
if (status === "done") {
  console.log(`${spec} is already built: its status is done.`);
  process.exit(0);
}
if (!status) stop(`${spec} has no "Status:" line. /interview writes specs that can be built.`);
if (!["approved", "building"].includes(status))
  stop(`${spec} isn't approved: its status is "${status}". Finish it with /interview first.`);
const questions = openQuestions(read(spec));
if (questions.length)
  stop(`${spec} still has open questions:\n  ${questions.join("\n  ")}\nSettle them with /interview first.`);
const list = milestones(read(spec));
if (uncommitted()) stop(`There are uncommitted changes. Commit or remove them first:\n${uncommitted()}`);
const commands = readCommands();
const allowed = readJson(path.join(project, ".claude/settings.json")).permissions?.allow ?? [];
const { forbidden, ...usual } = yourSettings();
const model = flags.model ?? usual.model;
if (git("branch", "--list", branch))
  stop(
    `The branch ${branch} already exists, and this script doesn't know what's on it. Rename or delete it.`,
  );
const ask = (...args) => spawnSync(AGENT, args, { cwd: project, env, encoding: "utf8" });
if (ask("--version").status !== 0)
  stop(`${AGENT} isn't installed, or doesn't start. See https://code.claude.com/docs/en/setup`);
if (ask("auth", "status").status !== 0) stop(`${AGENT} isn't signed in. Run: claude auth login`);

say("checking that everything passes before the run");
const before = failures(await runChecks("start"));
if (before.length)
  stop(`These have to pass first, or nobody can tell what the run broke.\n  ${before.join("\n  ")}`);
if (uncommitted())
  stop(`The checks change files, so nobody could tell what a session left behind:\n${uncommitted()}`);

const known = new Set(ignored()); // what the checks and your own work left in ignored places
const from = git("rev-parse", "HEAD");
let failed;
try {
  git("switch", "--quiet", "--create", branch);
} catch (e) {
  if (!git("branch", "--list", branch)) throw e;
  failed = e.message; // the branch is there: a hook of yours failed after that
}
state = {
  spec,
  branch,
  from,
  agent: AGENT,
  model: null,
  stopped: "it was cut off", // what's true if nothing gets to write the real reason
  milestones: list.map((m) => ({ ...m, status: "waiting", tries: 0 })),
};
save();
if (failed) stop(failed);
setStatus("building", `docs(spec): start building ${name}`);
const total = state.milestones.length;
for (const m of state.milestones) {
  const at = `milestone ${m.number} of ${total}:`;
  Object.assign(m, { status: "building", tries: m.tries + 1, from: git("rev-parse", "HEAD") });
  save();
  const others = branches();
  say(`${at} building "${m.title}" (try ${m.tries})`);
  const record = await session(m, at);
  state.model = record.model ?? state.model;
  const now = git("branch", "--show-current");
  if (now !== branch)
    stop(
      `This folder is on ${now ? `"${now}"` : "no branch"} now, not on ${branch}. Nothing was checked or changed. ${movedBranches(others)}`.trim(),
    );
  m.to = git("rev-parse", "HEAD");
  say(`${at} the session ended, checking its work`);
  m.problems = await check(m, record, others);
  const hidden = ignored().filter((f) => !known.has(f));
  m.warnings = hidden.map((f) => `Git ignores ${f}, so a fresh clone won't have it.`);
  hidden.forEach((f) => known.add(f));
  m.status = m.problems.length ? "failed" : "done";
  save();
  // Only this script says that a spec is built, since a later start believes it.
  if (m.problems.length || m.number < total) setStatus("building", `docs(spec): ${name} isn't built yet`);
  if (m.problems.length)
    stop(
      `It isn't done:\n  - ${m.problems.join("\n  - ")}\n\nWhat the session made is still here, on the branch and in this folder.`,
    );
  say(`${at} checks passed${m.number < total ? `, starting milestone ${m.number + 1}` : ""}`);
}
setStatus("done", `docs(spec): ${name} is built`);
state.stopped = null;
save();
console.log(`\nDone: all ${total} milestones of ${spec}.\n`);
summary();
