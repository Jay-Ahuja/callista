#!/usr/bin/env node
// Writes the Codex and Antigravity versions of this project's skills, subagents and approval rules.
// .claude/ is the source: edit there, then run this and commit both.
//
//   node scripts/agent-files.mjs            write them
//   node scripts/agent-files.mjs --check    write nothing; exit 1 if any are missing, out of date or left over
//   --app <folder>                          another project (default: the current folder)
//
//   .claude/skills/<name>/      → .agents/skills/<name>/       (Codex and Antigravity)
//   .claude/agents/<name>.md    → .codex/agents/<name>.toml, .agents/agents/<name>.md
//   .claude/hooks/codex-rules.mjs → .codex/rules/git-guard.rules
//
// Files without its "Generated from" line are yours: it never changes or deletes them.
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const args = process.argv.slice(2);
const APP = path.resolve(args.includes("--app") ? args[args.indexOf("--app") + 1] : ".");
const CHECK = args.includes("--check");
const at = (f) => path.join(APP, f);
const problems = [];

const MARK = "Generated from";
const note = (source) => `${MARK} ${source} by scripts/agent-files.mjs. Edit that file, not this one.`;
const isGenerated = (f) =>
  fs.existsSync(at(f)) && fs.readFileSync(at(f), "utf8").includes(`${MARK} .claude/`);
const walk = (dir) =>
  fs.existsSync(at(dir))
    ? fs
        .readdirSync(at(dir), { withFileTypes: true })
        .flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]))
    : [];

function parse(file) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(fs.readFileSync(at(file), "utf8"));
  if (!m) throw new Error(`${file}: no --- frontmatter --- at the top`);
  const fields = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = /^([\w-]+):\s*(.*)$/.exec(line);
    if (kv) fields[kv[1]] = kv[2];
  }
  return { fields, body: m[2].trim() };
}
const unquote = (v) =>
  /^".*"$/.test(v) ? JSON.parse(v) : /^'.*'$/.test(v) ? v.slice(1, -1).replaceAll("''", "'") : v;

const out = new Map(); // path → content

// --- skills ---
// Only name and description are in the shared Agent Skills format; the rest are Claude Code's.
for (const file of walk(".claude/skills")) {
  const [, , name, ...rest] = file.split("/");
  const target = `.agents/skills/${name}`;
  if (rest.join("/") !== "SKILL.md") {
    if (rest.length) out.set(`${target}/${rest.join("/")}`, fs.readFileSync(at(file)));
    continue;
  }
  const { fields, body } = parse(file);
  const head = [`name: ${fields.name}`, `description: ${fields.description}`];
  if (fields["user-invocable"] === "false") head.push("disable-slash-command: true"); // Antigravity
  const text = body.replaceAll(
    "$ARGUMENTS",
    "(the text typed after this skill's name, or the request you started it for)",
  ); // only Claude Code fills it in
  out.set(`${target}/SKILL.md`, `---\n${head.join("\n")}\n---\n\n<!-- ${note(file)} -->\n\n${text}\n`);
  if (fields["disable-model-invocation"] === "true")
    out.set(`${target}/agents/openai.yaml`, `# ${note(file)}\npolicy:\n  allow_implicit_invocation: false\n`);
}

// --- subagents ---
for (const file of walk(".claude/agents").filter((f) => f.endsWith(".md"))) {
  const name = path.basename(file, ".md");
  const { fields, body } = parse(file);
  if (body.includes("'''")) throw new Error(`${file}: ''' can't appear in the text, it ends the TOML string`);
  const description = JSON.stringify(unquote(fields.description));
  out.set(
    `.codex/agents/${name}.toml`,
    `# ${note(file)}\nname = "${fields.name}"\ndescription = ${description}\ndeveloper_instructions = '''\n${body}\n'''\n`,
  );
  // No `tools`: Claude Code's names mean nothing here, and an unknown name can hang the subagent.
  out.set(
    `.agents/agents/${name}.md`,
    `---\nname: ${fields.name}\ndescription: ${fields.description}\nmainAgent: false\n---\n\n<!-- ${note(file)} -->\n\n${body}\n`,
  );
}

// --- Codex approval rules ---
const RULES = ".claude/hooks/codex-rules.mjs";
if (fs.existsSync(at(RULES))) {
  const { CODEX_PROMPT, CODEX_ALLOW } = await import(pathToFileURL(at(RULES)));
  const rule = (decision) => (r) =>
    `prefix_rule(\n    pattern = ${JSON.stringify(r.pattern)},\n    decision = "${decision}",\n` +
    `    justification = ${JSON.stringify(r.justification)},\n    match = [${JSON.stringify(r.example)}],\n)\n`;
  out.set(
    ".codex/rules/git-guard.rules",
    `# ${note(RULES)}\n# Your own rules, such as this project's test commands, go in another file in this folder.\n\n` +
      [...CODEX_PROMPT.map(rule("prompt")), ...CODEX_ALLOW.map(rule("allow"))].join("\n"),
  );
}

// --- compare, then write ---
const ours = (f) => {
  const skill = /^\.agents\/skills\/[^/]+/.exec(f)?.[0];
  return isGenerated(f) || (skill !== undefined && isGenerated(`${skill}/SKILL.md`));
};
const existing = [".agents/skills", ".agents/agents", ".codex/agents", ".codex/rules"]
  .flatMap(walk)
  .filter(ours);
const changes = [];
for (const [f, content] of out) {
  const want = Buffer.from(content);
  if (!fs.existsSync(at(f))) changes.push([f, "missing", want]);
  else if (!fs.readFileSync(at(f)).equals(want)) {
    if (ours(f)) changes.push([f, "out of date", want]);
    else problems.push(`${f}: in the way, and not generated. Move your version into .claude/ or rename it.`);
  }
}
for (const f of existing) if (!out.has(f)) changes.push([f, "left over from something removed", null]);

if (CHECK) problems.push(...changes.map(([f, why]) => `${f}: ${why}`));
else
  for (const [f, , content] of changes) {
    if (content) {
      fs.mkdirSync(path.dirname(at(f)), { recursive: true });
      fs.writeFileSync(at(f), content);
    } else {
      fs.rmSync(at(f));
      for (let d = path.dirname(f); !fs.readdirSync(at(d)).length; d = path.dirname(d)) fs.rmdirSync(at(d));
    }
  }

if (problems.length) {
  console.error(`agent files: ${problems.length} problem(s)\n${problems.map((p) => `  - ${p}`).join("\n")}`);
  if (CHECK) console.error("Run: node scripts/agent-files.mjs, then commit the result.");
  process.exit(1);
}
console.log(
  CHECK ? `agent files: ok (${out.size})` : `agent files: ${changes.length} changed, ${out.size} in total`,
);
