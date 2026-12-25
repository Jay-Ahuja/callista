#!/usr/bin/env node
// PreToolUse hook for shell commands, in Claude Code, Codex and Antigravity (`--agent codex`, `--agent antigravity`).
// Permission rules in settings.json match how a command is written, so a different spelling
// can slip past them. This hook splits the command the way a shell would (quotes, substitutions, subshells, heredocs,
// `bash -c`, `xargs`, `sudo` …), so it sees every command that would run, and ignores text that wouldn't: a commit
// message may mention `git push --force`. It answers:
//   deny: force-push, skipping or turning off the commit hooks, destroying history, deleting the project, its .git or
//         anything outside the project and temp folders, printing a .env file
//   ask:  push, rewriting history, throwing away uncommitted work, recursive deletes, publishing, merging a pull request
// Anything else: no decision (normal permission rules apply).
//
// It's a guardrail, not a sandbox. It can't see inside variables ($CMD), scripts, aliases or other languages.
import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { CODEX_PROMPT } from "./codex-rules.mjs";

// ---------------------------------------------------------------------------------------------
// 1. Split a script into the simple commands it would run
// ---------------------------------------------------------------------------------------------
const MAX_DEPTH = 20;

/** Returns [{ words, reads: files after `<`, stdin: heredoc and <<< text, pipedFrom: command before the `|` }] */
function scan(src, depth, { textOnly = false } = {}) {
  const commands = [];
  const heredocs = []; // seen on this line; their bodies start on the next one
  let i = 0;

  // Substitutions found inside quoted text also land in `commands`. `end` is '"', or null for a heredoc body.
  function quotedText(end, level) {
    let text = "";
    while (i < src.length && src[i] !== end) {
      if (src[i] === "\\") {
        const next = src[i + 1] ?? "";
        if (next !== "\n") text += '"\\$`'.includes(next) ? next : `\\${next}`;
        i += 2;
      } else text += substitution(level) ?? src[i++];
    }
    i++;
    return text;
  }

  // At `$(…)`, `$((…))` or a backtick: scan what's inside and return a placeholder. Otherwise null.
  function substitution(level) {
    if (src.startsWith("$((", i) && arithmetic(i + 1)) return "$((…))";
    if (src.startsWith("$(", i)) {
      i += 2;
      list(")", level + 1);
      return "$(…)";
    }
    if (src[i] !== "`") return null;
    let inner = "";
    for (i++; i < src.length && src[i] !== "`"; i++) {
      if (src[i] === "\\" && "`\\$".includes(src[i + 1])) i++;
      inner += src[i];
    }
    i++;
    commands.push(...scan(inner, level + 1));
    return "`…`";
  }

  // `((…))` at `start` is arithmetic, or two subshells: `((a); (b))`. Shells decide by trying both. Scanning the inside
  // on its own covers both: arithmetic holds no commands, and a shift (`1 << 2`) can't pass for a heredoc that hides
  // the lines after it. False if it never closes.
  function arithmetic(start) {
    let open = 0;
    for (let j = start; j < src.length; j++) {
      if (src[j] === "(") open++;
      if (src[j] === ")" && --open === 0) {
        commands.push(...scan(src.slice(start + 1, j), depth + 1));
        i = j + 1;
        return true;
      }
    }
    return false;
  }

  function list(close, level) {
    if (level > MAX_DEPTH) throw new Error("nested too deep");
    const start = (pipedFrom = null) => ({ words: [], reads: [], stdin: [], pipedFrom });
    let cmd = start();
    let word = null;
    let quoted = false;
    let redirect = null;
    const add = (s) => (word = (word ?? "") + s);
    const endWord = () => {
      if (word === null) return;
      if (redirect === "<<" || redirect === "<<-") heredocs.push({ cmd, redirect, delimiter: word, quoted });
      else if (redirect === "<<<") cmd.stdin.push(word);
      else if (redirect === "<") cmd.reads.push(word);
      else if (!redirect) cmd.words.push(word);
      word = redirect = null;
      quoted = false;
    };
    const endCommand = ({ piped = false } = {}) => {
      endWord();
      redirect = null;
      commands.push(cmd);
      cmd = start(piped ? cmd : null);
    };

    while (i < src.length) {
      const c = src[i];
      if (c === "\\") {
        if (src[i + 1] !== "\n") {
          add(src[i + 1] ?? "");
          quoted = true;
        }
        i += 2;
      } else if (c === "'" || src.startsWith("$'", i)) {
        const ansi = c === "$";
        i += ansi ? 2 : 1;
        add("");
        quoted = true;
        for (; i < src.length && src[i] !== "'"; i++) {
          if (ansi && src[i] === "\\") i++;
          add(src[i] ?? "");
        }
        i++;
      } else if (c === '"') {
        i++;
        add(quotedText('"', level));
        quoted = true;
      } else if (c === "$" || c === "`") {
        add(substitution(level) ?? src[i++]);
      } else if ((c === "<" || c === ">") && src[i + 1] === "(") {
        i += 2;
        list(")", level + 1);
        add("/dev/fd/…");
      } else if (c === "<" || c === ">" || src.startsWith("&>", i)) {
        if (/^\d+$/.test(word ?? "") && !quoted) word = null; // the 2 in 2>file
        endWord();
        const op = /^(<<<|<<-|<<|<>|<&|<|&>>|&>|>>|>\||>&|>)/.exec(src.slice(i, i + 3))[0];
        i += op.length;
        redirect = op.startsWith("<<") ? op : op.startsWith("<") ? "<" : ">";
      } else if (c === "(") {
        endCommand();
        if (src[i + 1] === "(" && arithmetic(i)) continue;
        i++;
        list(")", level + 1);
      } else if (c === ")") {
        endCommand();
        i++;
        if (close) return;
      } else if (c === "\n") {
        endCommand();
        i++;
        readHeredocs(level);
      } else if (";&|".includes(c)) {
        const op = /^(\|\||\|&|&&|;;|.)/.exec(src.slice(i, i + 2))[0];
        endCommand({ piped: op === "|" || op === "|&" });
        i += op.length;
      } else if (/\s/.test(c)) {
        endWord();
        i++;
      } else if (c === "#" && word === null) {
        while (i < src.length && src[i] !== "\n") i++;
      } else {
        add(c);
        i++;
      }
    }
    endCommand();
  }

  function readHeredocs(level) {
    for (const { cmd, redirect, delimiter, quoted } of heredocs.splice(0)) {
      let body = "";
      while (i < src.length) {
        const end = src.indexOf("\n", i) < 0 ? src.length : src.indexOf("\n", i);
        const line = src.slice(i, end);
        i = end + 1;
        if ((redirect === "<<-" ? line.replace(/^\t+/, "") : line) === delimiter) break;
        body += `${line}\n`;
      }
      cmd.stdin.push(body);
      if (!quoted) commands.push(...scan(body, level + 1, { textOnly: true })); // its $(…) do run
    }
  }

  if (textOnly) quotedText(null, depth);
  else list(null, depth);
  return commands;
}

// ---------------------------------------------------------------------------------------------
// 2. Find the program a command really runs
// ---------------------------------------------------------------------------------------------
const KEYWORDS = new Set(["if", "then", "elif", "else", "while", "until", "do", "!", "{", "}", "coproc"]);
const ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*\+?=/;
// Programs that run the rest of their arguments. `values`: short options followed by a value. `skip`: operands of its own.
const WRAPPERS = {
  sudo: { values: "ugpCThrtUDR", longs: ["--user", "--group", "--chdir", "--host", "--prompt"] },
  doas: { values: "uC" },
  env: { values: "uCP", longs: ["--unset", "--chdir"] },
  command: {},
  builtin: {},
  exec: { values: "a" },
  time: { values: "fo" },
  nohup: {},
  setsid: {},
  timeout: { values: "ks", longs: ["--kill-after", "--signal"], skip: 1 },
  nice: { values: "n", longs: ["--adjustment"] },
  ionice: { values: "cnp" },
  stdbuf: { values: "ioe" },
  caffeinate: { values: "tw" },
  flock: { values: "wE", skip: 1 },
  watch: { values: "n", longs: ["--interval"] },
  xargs: { values: "IEdLnPsaJRS", longs: ["--max-args", "--max-procs", "--delimiter", "--arg-file"] },
  npx: { values: "p", longs: ["--package"] },
  bunx: {},
};
const SHELLS = new Set(["sh", "bash", "zsh", "dash", "ksh"]);

/** Splits arguments into short flags, long options (without `=value`), operands, and what follows `--`. */
function parseArgs(args, { values = "", longs = [], attached = "" } = {}) {
  const out = { shorts: new Set(), longs: [], operands: [], paths: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === "--") {
      out.paths = args.slice(i + 1);
      break;
    }
    if (a.startsWith("--")) {
      out.longs.push(a.split("=")[0]);
      if (longs.includes(a)) i++;
    } else if (a.startsWith("-") && a.length > 1) {
      for (let j = 1; j < a.length; j++) {
        out.shorts.add(a[j]);
        if (attached.includes(a[j])) break; // -S<key>: the rest is its value
        if (values.includes(a[j])) {
          if (j === a.length - 1) i++; // -m <value>; otherwise -m<value>
          break;
        }
      }
    } else out.operands.push(a);
  }
  // Programs accept shortened long options, so --no-verif counts as --no-verify. `min` is the shortest to accept.
  out.long = (name, min = name) => out.longs.some((l) => name.startsWith(l) && l.length >= min.length);
  return out;
}

function unwrap(words) {
  let w = [...words];
  while (w.length) {
    const name = path.posix.basename(w[0]);
    if (KEYWORDS.has(w[0]) || ASSIGNMENT.test(w[0])) w.shift();
    else if (Object.hasOwn(WRAPPERS, name)) {
      const { values = "", longs = [], skip = 0 } = WRAPPERS[name];
      w.shift();
      if (name === "command" && /^-[vV]/.test(w[0] ?? "")) return []; // only looks the command up
      while (w[0]?.startsWith("-") && w[0].length > 1) {
        const opt = w.shift();
        const at = opt.startsWith("--") ? -1 : [...opt].findIndex((ch, k) => k > 0 && values.includes(ch));
        if (longs.includes(opt) || (at > 0 && at === opt.length - 1)) w.shift();
      }
      w = w.slice(skip);
    } else break;
  }
  return w;
}

// ---------------------------------------------------------------------------------------------
// 3. The policy
// ---------------------------------------------------------------------------------------------
const findings = [];
let cwd = "";

function inspectScript(script, depth) {
  for (const cmd of scan(script, depth)) inspect(cmd.words, cmd, depth);
}

function inspect(rawWords, cmd, depth) {
  const words = unwrap(rawWords);
  const text = words.join(" ").replace(/\s+/g, " ");
  const shown = `"${text.length > 120 ? `${text.slice(0, 120)}…` : text}"`;
  const add = (decision, why) => findings.push([decision, `${shown} ${why}`]);
  if (cmd.reads.some(isEnvFile)) add("deny", "reads a .env file, which holds secrets.");
  if (words.length === 0) return;
  const bin = path.posix.basename(words[0]);
  const args = words.slice(1);

  if (SHELLS.has(bin)) {
    const { script, readsStdin } = shellScript(args);
    if (script !== undefined) inspectScript(script, depth + 1);
    if (readsStdin) for (const s of stdinOf(cmd)) inspectScript(s, depth + 1);
  } else if (bin === "eval") inspectScript(args.join(" "), depth + 1);
  else if (bin === "find") {
    if (args.includes("-delete")) add("ask", "deletes every file it finds.");
    args.forEach((a, i) => {
      if (!/^-(exec|ok)(dir)?$/.test(a)) return;
      const rest = args.slice(i + 1);
      const end = rest.findIndex((x) => x === ";" || x === "+");
      inspect(end < 0 ? rest : rest.slice(0, end), { reads: [], stdin: [], pipedFrom: null }, depth + 1);
    });
  } else if (bin === "git") inspectGit(args, add);
  else if (bin === "rm") inspectRm(args, add);
  else if (Object.hasOwn(READERS, bin)) {
    const { shorts, longs, operands, paths } = parseArgs(args, { values: READERS[bin] ?? "" });
    const patternGiven =
      shorts.has("e") || shorts.has("f") || longs.some((l) => /^--(regexp|expression|file)$/.test(l));
    const files = [...operands, ...paths].slice(PATTERN_FIRST.has(bin) && !patternGiven ? 1 : 0);
    if (files.some(isEnvFile)) add("deny", "prints a .env file, which holds secrets.");
  } else inspectPublishing(bin, args, add);
}

function shellScript(args) {
  let command = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (/^--(rcfile|init-file)$/.test(a)) i++;
    else if (/^[-+]./.test(a)) {
      if (a.startsWith("--")) continue;
      if (a.includes("c")) command = true;
      if (/o$/i.test(a)) i++; // -o pipefail
    } else return command ? { script: a } : {}; // otherwise a script file, which we can't see into
  }
  return { readsStdin: !command };
}
function stdinOf(cmd) {
  const from = cmd.pipedFrom;
  if (!from) return cmd.stdin;
  const [bin, ...args] = unwrap(from.words);
  const printed = bin === "echo" || bin === "printf" ? [args.join(" ").replaceAll("\\n", "\n")] : [];
  return [...cmd.stdin, ...from.stdin, ...printed];
}

// --- git ---
const MESSAGE = ["--message", "--file"];
const GIT_VALUES = {
  commit: {
    values: "mFCct",
    attached: "Su",
    longs: [
      ...MESSAGE,
      "--author",
      "--date",
      "--reuse-message",
      "--reedit-message",
      "--template",
      "--trailer",
    ],
  },
  merge: { values: "mFsX", attached: "S", longs: [...MESSAGE, "--strategy", "--strategy-option"] },
  push: { values: "o", longs: ["--push-option", "--repo", "--receive-pack", "--exec"] },
  checkout: { values: "bB" },
  switch: { values: "cC" },
  restore: { values: "s", longs: ["--source"] },
  clean: { values: "e", longs: ["--exclude"] },
  config: { values: "f", longs: ["--file", "--type", "--default"] },
  "update-ref": { values: "m" },
};
const RUNS_HOOKS = new Set(["commit", "push", "merge", "pull", "rebase", "am", "cherry-pick", "revert"]);
const HOOKS_OFF = "turns off or replaces the commit hooks. Fix what the checks report instead.";
const isHooksKey = (k) => /^core\.hookspath$/i.test(k);
const isProjectHooks = (v) => /^(\.\/)?\.(githooks|husky(\/_)?)\/?$/.test(v);

function inspectGit(all, add) {
  // Git's own options come before the subcommand.
  let i = 0;
  for (; i < all.length && all[i].startsWith("-"); i++) {
    if (all[i] === "-c") {
      const [key, ...value] = (all[i + 1] ?? "").split("=");
      if (isHooksKey(key) && !isProjectHooks(value.join("="))) add("deny", HOOKS_OFF);
    }
    if (/^--config-env=core\.hookspath=/i.test(all[i])) add("deny", HOOKS_OFF);
    if (["-C", "-c", "--git-dir", "--work-tree", "--namespace"].includes(all[i])) i++;
  }
  const sub = all[i];
  const { shorts, longs, long, operands, paths } = parseArgs(all.slice(i + 1), GIT_VALUES[sub]);
  const force = shorts.has("f") || long("--force", "--fo");
  const discards = "discards uncommitted work.";

  if (RUNS_HOOKS.has(sub) && (long("--no-verify", "--no-v") || (sub === "commit" && shorts.has("n"))))
    add("deny", "skips the pre-commit checks (--no-verify). Fix what the checks report instead.");

  switch (sub) {
    case "push":
      if (
        shorts.has("f") ||
        longs.some((l) => l.startsWith("--forc")) ||
        long("--mirror", "--mi") ||
        [...operands, ...paths].some((a) => a.startsWith("+"))
      )
        add(
          "deny",
          "force-pushes, which can destroy history on the remote. Ask the user to do it themselves if it's really needed.",
        );
      else if (shorts.has("d") || long("--delete", "--de") || operands.some((a) => a.startsWith(":")))
        add("ask", "deletes a remote branch.");
      else add("ask", "pushes to the remote.");
      break;
    case "config": {
      const at = operands.findIndex(isHooksKey);
      if (at < 0) break;
      const value = operands[at + 1];
      const unset = operands[0] === "unset" || longs.some((l) => l.startsWith("--unset"));
      if (unset || (value !== undefined && !isProjectHooks(value))) add("deny", HOOKS_OFF);
      break;
    }
    case "reset":
      if (long("--hard", "--ha") || long("--merge", "--me") || long("--keep", "--k")) add("ask", discards);
      break;
    case "checkout":
      if (force || paths.length || operands.includes(".")) add("ask", discards);
      break;
    case "restore":
      // --staged alone only unstages
      if (!(shorts.has("S") || long("--staged", "--st")) || shorts.has("W") || long("--worktree", "--w"))
        add("ask", discards);
      break;
    case "switch":
      if (force || long("--discard-changes", "--di")) add("ask", discards);
      break;
    case "stash":
      if (["drop", "clear"].includes(operands[0])) add("ask", "permanently deletes stashed work.");
      break;
    case "clean":
      if (force && !shorts.has("n") && !long("--dry-run", "--d"))
        add("ask", "permanently deletes untracked files.");
      break;
    case "branch":
      if (shorts.has("D") || ((shorts.has("d") || long("--delete", "--de")) && force))
        add("ask", "force-deletes a branch.");
      break;
    case "worktree":
      if (operands[0] === "remove" && force) add("ask", "deletes a worktree with its uncommitted work.");
      break;
    case "merge":
      // In Claude Code settings.json asks, so that you can turn it off there (docs/guardrails.md).
      if (agent !== "claude") add("ask", "merges a branch.");
      break;
    case "rebase":
      add("ask", "rewrites history.");
      break;
    case "reflog":
      if (["expire", "delete"].includes(operands[0]))
        add("deny", "deletes the history that lets you undo mistakes.");
      break;
    case "update-ref":
      if (shorts.has("d")) add("deny", "deletes history.");
      else add("ask", "moves a branch or other ref, which can rewrite history."); // any ref: Codex rules can't read its name
      break;
    case "filter-branch":
    case "filter-repo":
      add("deny", "rewrites history.");
  }
}

// --- rm ---
function inspectRm(args, add) {
  const { shorts, long, operands, paths } = parseArgs(args);
  if (!shorts.has("r") && !shorts.has("R") && !long("--recursive", "--r")) return;
  const bad = [...operands, ...paths].map(offLimits).find(Boolean);
  if (bad) add("deny", `would delete ${bad}.`);
  else add("ask", "deletes a folder and everything in it.");
}
const TEMP = ["/tmp", "/private/tmp", "/var/tmp", "/var/folders", "/private/var/folders", os.tmpdir()];
const inside = (p, dir) => p.startsWith(`${dir}/`);
function offLimits(target) {
  if (/^(~|\$HOME\b|\$\{HOME\})/.test(target)) return "your home folder or something in it";
  const p = path.posix.normalize(target).replace(/\/\*?$/, "");
  if (path.posix.basename(p) === ".git" && !TEMP.some((t) => inside(p, t)))
    return "the repo's history (.git)";
  if (!target.startsWith("/"))
    return /^(\.|(\.\.\/)*\.\.)$/.test(p) ? "this project or a folder around it" : null;
  if (cwd && (p === cwd || inside(cwd, p))) return "this project or a folder around it";
  if ((cwd && inside(p, cwd)) || TEMP.some((t) => inside(p, t))) return null;
  return "something outside this project";
}

// --- printing secrets ---
// The value of each entry: its short options that take a value.
const READERS = {
  ...Object.fromEntries(
    "cat tac less more nl bat strings xxd od hexdump base64 sort uniq paste diff"
      .split(" ")
      .map((b) => [b, ""]),
  ),
  head: "nc",
  tail: "nc",
  cut: "dfbc",
  sed: "ef",
  awk: "vFf",
  grep: "ABCmefdD",
  egrep: "ABCmefdD",
  fgrep: "ABCmefdD",
  rg: "ABCmefgtTjrM",
};
const PATTERN_FIRST = new Set(["sed", "awk", "grep", "egrep", "fgrep", "rg"]);
function isEnvFile(file) {
  const name = path.posix.basename(file);
  return /^\.env($|[.*?[])/.test(name) && !/^\.env\.(example|sample|template)$/.test(name);
}

// --- anything that leaves your machine ---
// Production deploys. Previews and drafts are left alone. A new host also needs its commands in codex-rules.mjs.
const vercel = ({ starts, longs, args }) =>
  longs.includes("--prod") ||
  /(^| )--target[= ]production( |$)/.test(args.join(" ")) ||
  starts("promote") ||
  starts("rollback");
const netlify = ({ starts, longs, shorts }) =>
  starts("deploy") && (longs.includes("--prod") || shorts.has("p"));
const fly = ({ starts }) => starts("deploy");
const DEPLOYS = {
  vercel,
  vc: vercel,
  netlify,
  ntl: netlify,
  fly,
  flyctl: fly,
  wrangler: ({ starts }) => starts("deploy") || starts("pages", "deploy"),
  firebase: ({ starts }) => starts("deploy"),
  railway: ({ starts }) => starts("up"),
};
const PACKAGE_MANAGERS = ["npm", "pnpm", "yarn", "bun"];
function inspectPublishing(bin, args, add) {
  const { operands, longs, shorts } = parseArgs(args, { values: "R", longs: ["--repo", "--target"] });
  const starts = (...w) => w.every((x, i) => operands[i] === x);
  if (PACKAGE_MANAGERS.includes(bin)) {
    if (starts("publish") || starts("npm", "publish")) add("ask", "publishes a package.");
    const script = operands[0] === "run" ? operands[1] : bin === "yarn" ? operands[0] : undefined;
    if (/^deploy(:prod(uction)?)?$/.test(script)) add("ask", "deploys to production.");
  }
  if (bin === "gh" && starts("pr", "merge")) add("ask", "merges a pull request.");
  if (bin === "gh" && starts("repo", "delete")) add("ask", "deletes a GitHub repository.");
  if (DEPLOYS[bin]?.({ starts, longs, shorts, args })) add("ask", "deploys to production.");
}

// ---------------------------------------------------------------------------------------------
// 4. Read the hook input, answer
// ---------------------------------------------------------------------------------------------
const agent = process.argv.includes("--agent") ? process.argv[process.argv.indexOf("--agent") + 1] : "claude";
let input;
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0); // not our business; never block on a parse failure
}
const call = agent === "antigravity" ? input?.toolCall?.args : input?.tool_input;
const command = String(call?.command ?? call?.CommandLine ?? "");
cwd = String(input?.cwd ?? "").replace(/\/$/, "");
try {
  inspectScript(command, 0);
  // Claude Code blocks its Read tool through settings.json; Antigravity's comes here. Codex reads through the shell.
  if (isEnvFile(String(call?.Path ?? ""))) findings.push(["deny", "a .env file holds secrets."]);
} catch (e) {
  findings.push(["ask", `couldn't follow this command (${e.message}), so check it yourself.`]);
}
if (findings.length === 0) process.exit(0);

let decision = findings.some(([d]) => d === "deny") ? "deny" : "ask";
let reason = `git-guard: ${[...new Set(findings.filter(([d]) => d === decision).map(([, r]) => r))].join(" ")}`;

// Codex can't ask from a hook: it reports an error and runs the command. Its approval rules ask instead, but only see
// the start of a plain command. When no rule would match, block, and say how to get the user asked.
if (agent === "codex" && decision === "ask") {
  const plain = !/[$`<>()|&;*?{}\\\n]/.test(command);
  const words = command.trim().split(/\s+/);
  if (plain && CODEX_PROMPT.some(({ pattern }) => pattern.every((w, k) => words[k] === w))) process.exit(0);
  decision = "deny";
  reason +=
    " This needs the user's approval, and Codex only asks for a plain command: run it alone, with no pipes, redirects," +
    " variables, wildcards or `cd … &&` (set the working directory instead of using -C), and put options first, as in" +
    " `git reset --hard <commit>` or `rm -rf <folder>`.";
}

process.stdout.write(
  JSON.stringify(
    agent === "antigravity"
      ? { decision: decision === "ask" ? "force_ask" : decision, reason }
      : {
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            permissionDecision: decision,
            permissionDecisionReason: reason,
          },
        },
  ),
);
process.exit(0);
