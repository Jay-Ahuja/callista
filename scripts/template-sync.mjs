#!/usr/bin/env node
// Three-way template sync: compares each template-managed file across
//   base   = the template version this app was created from (or last synced to)
//   theirs = the template version you're syncing to
//   ours   = the app's current file
// and sorts it into what's safe to apply and what needs judgment. Used by /template-sync.
//
//   node scripts/template-sync.mjs --template <git URL or local clone> [--app .] [--from v3.3.0] [--to v3.4.0] [--apply] [--json]
//
// --from defaults to the version in AGENTS.md, or CLAUDE.md in older apps ("Template: <url> v3.3.0"); --to defaults to the newest v* tag.
// "Use this template" copies main, not a tag, so an app can record a version that was never tagged. Then the base is
// the template commit with that VERSION whose files look most like the app's.
// Without --apply nothing is written. With --apply only *safe* changes are written; everything that needs a
// decision goes to .template-sync/ for review (3-way merge drafts, upstream diffs for merged files).
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const flag = (name) => args.includes(`--${name}`);

const APP = path.resolve(opt("app") ?? ".");
const OUT = path.join(APP, ".template-sync");
const git = (cwd, ...a) =>
  execFileSync("git", a, { cwd, maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
const fail = (msg) => {
  console.error(`template-sync: ${msg}`);
  process.exit(2);
};

// --- template source ---
let template = opt("template");
if (!template)
  fail("--template <git URL or local path> is required (it's in AGENTS.md: 'Template: <url> vX.Y.Z').");
if (!fs.existsSync(template)) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "template-sync-"));
  execFileSync("git", ["clone", "--quiet", template, dir], { stdio: "inherit" });
  template = dir;
}
template = path.resolve(template);

// --- versions ---
const semver = (t) => t.replace(/^v/, "").split(".").map(Number);
const cmp = (a, b) => {
  const [x, y] = [semver(a), semver(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
};
const tags = git(template, "tag", "-l", "v*")
  .toString()
  .split("\n")
  .filter((t) => /^v\d+\.\d+\.\d+$/.test(t))
  .sort(cmp);
if (tags.length === 0) fail("the template has no vX.Y.Z tags.");

let from = opt("from");
if (!from) {
  const m = ["AGENTS.md", "CLAUDE.md"]
    .map((f) => path.join(APP, f))
    .filter((f) => fs.existsSync(f))
    .map((f) => /Template:.*?\b(v\d+\.\d+\.\d+)\b/.exec(fs.readFileSync(f, "utf8")))
    .find(Boolean);
  if (!m) fail("no --from given and no 'Template: <url> vX.Y.Z' line in AGENTS.md or CLAUDE.md.");
  from = m[1];
}
const to = opt("to") ?? tags.at(-1);
if (!tags.includes(to)) fail(`tag ${to} not found in the template (have: ${tags.join(", ")}).`);
if (!/^v\d+\.\d+\.\d+$/.test(from)) fail(`--from ${from} isn't a vX.Y.Z version.`);

// --- manifest (read at the target version) ---
const trees = new Map(); // ref → Map(path → blob id)
const tree = (ref) => {
  if (!trees.has(ref)) {
    const entries = git(template, "ls-tree", "-r", "-z", ref).toString().split("\0").filter(Boolean);
    trees.set(ref, new Map(entries.map((e) => [e.slice(e.indexOf("\t") + 1), e.split(/[ \t]/)[2]])));
  }
  return trees.get(ref);
};
const blobs = new Map(); // most files are the same in every version, so each distinct one is read once
const show = (ref, file) => {
  const id = tree(ref).get(file);
  if (!id) return null; // file doesn't exist at that version
  if (!blobs.has(id)) blobs.set(id, git(template, "cat-file", "blob", id));
  return blobs.get(id);
};
const manifestRaw = show(to, "template.json");
if (!manifestRaw) fail(`template.json missing at ${to}.`);
const manifest = JSON.parse(manifestRaw.toString());
const under = (file, prefixes) => prefixes.some((p) => (p.endsWith("/") ? file.startsWith(p) : file === p));
const excluded = (f) => under(f, manifest.templateOnly ?? []) || under(f, manifest.removedAtBootstrap ?? []);

const managedFiles = (refs) => {
  const out = new Set();
  for (const ref of refs)
    for (const f of tree(ref).keys()) if (under(f, manifest.managed) && !excluded(f)) out.add(f);
  return out;
};
const readOurs = (f) => {
  const p = path.join(APP, f);
  return fs.existsSync(p) ? fs.readFileSync(p) : null;
};
const same = (a, b) => (a === null && b === null) || (a !== null && b !== null && Buffer.compare(a, b) === 0);
// Formatters (Prettier in apps) re-pad tables, re-wrap and re-space text. That isn't an edit, so text files are
// also compared with whitespace and table padding ignored.
const TEXT = /\.(md|json|ya?ml|m?js|ts|tsx|sh|txt)$|(^|\/)\.[a-z]+ignore$|(^|\/)pre-commit$/;
const norm = (buf) =>
  buf
    .toString("utf8")
    .replace(/\s+/g, " ")
    .replace(/ ?\| ?/g, "|")
    .replace(/-{3,}/g, "---")
    .trim();
const sameContent = (f, a, b) =>
  same(a, b) || (a !== null && b !== null && TEXT.test(f) && norm(a) === norm(b));

// --- base: the tag, or for a version that was never tagged, the commit the app was most likely copied from ---
// The candidate that agrees with the app on the most files. On a tie the first wins, so pass the oldest first: a base
// that's too old turns an update into a question, while one that's too new would hide it.
const closest = (refs) => {
  const all = managedFiles(refs);
  let best = { ref: null, score: -1 };
  for (const ref of refs) {
    let score = 0;
    for (const f of all) if (sameContent(f, readOurs(f), show(ref, f))) score++;
    if (score > best.score) best = { ref, score, of: all.size };
  }
  return best;
};
let baseRef = from;
let baseNote;
if (!tags.includes(from)) {
  const history = git(template, "rev-list", "--reverse", "HEAD").toString().split("\n").filter(Boolean);
  let hits = "";
  try {
    // One process for the whole history. Prints "<commit>:VERSION" per match; exits 1 when there are none.
    hits = git(
      template,
      "grep",
      "-lE",
      `^${from.slice(1).replaceAll(".", "\\.")}[[:space:]]*$`,
      ...history,
      "--",
      "VERSION",
    ).toString();
  } catch (e) {
    if (e.status !== 1) throw e;
  }
  const commits = history.filter((c) => hits.includes(`${c}:`));
  if (commits.length === 0) {
    const near = closest(tags);
    fail(
      `version ${from} not found in the template: no tag, and no commit with that VERSION (tags: ${tags.join(", ")}).\n` +
        `  The closest match to this app's files is ${near.ref} (${near.score} of ${near.of} agree). If that's right, run again with --from ${near.ref}`,
    );
  }
  const { ref, score, of } = closest(commits);
  baseRef = git(template, "rev-parse", "--short", ref).toString().trim();
  baseNote = `${from} was never tagged. Comparing with template commit ${baseRef}, the closest of the ${commits.length} with that VERSION (${score} of ${of} files agree with this app).`;
}

if (cmp(from, to) > 0) fail(`--from ${from} is newer than --to ${to}.`);
const baseLabel = baseRef === from ? from : `${from} (${baseRef})`;

// --- classify managed files ---
const files = managedFiles([baseRef, to]);
const report = {
  from,
  to,
  base: baseRef,
  ...(baseNote && { baseNote }),
  template: opt("template"),
  safe: [],
  conflicts: [],
  merged: [],
  skipped: [],
};
for (const f of [...files].sort()) {
  const base = show(baseRef, f);
  const theirs = show(to, f);
  const ours = readOurs(f);
  const entry = { file: f };
  if (same(base, theirs)) continue; // template didn't change it
  if (sameContent(f, ours, theirs)) {
    report.skipped.push({ ...entry, why: "already up to date" });
  } else if (sameContent(f, ours, base)) {
    const formattingOnly = !same(ours, base);
    report.safe.push({
      ...entry,
      action: theirs === null ? "delete" : base === null ? "add" : "update",
      ...(formattingOnly && { formattingOnly }),
    });
  } else if (ours === null && base !== null) {
    report.conflicts.push({ ...entry, why: "you deleted it; the template changed it" });
  } else if (ours !== null && base === null && theirs !== null) {
    report.conflicts.push({ ...entry, why: "the template added a file where you already have one" });
  } else if (theirs === null) {
    report.conflicts.push({ ...entry, why: "the template removed it; you changed it" });
  } else {
    report.conflicts.push({ ...entry, why: "both you and the template changed it" });
  }
}

// --- merged files: report the upstream diff; the agent applies it into the app's own version ---
// A file the template has renamed since is compared with its old self, so only real changes show up in the diff.
const oldName = (f) => (show(baseRef, f) === null ? manifest.movedFrom?.[f] : undefined);
for (const f of manifest.merged ?? []) {
  const movedFrom = oldName(f);
  if (same(show(baseRef, movedFrom ?? f), show(to, f))) continue;
  report.merged.push({ file: f, ...(movedFrom && { movedFrom }) });
}

// --- apply ---
if (flag("apply")) {
  fs.rmSync(OUT, { recursive: true, force: true });
  for (const { file, action } of report.safe) {
    const p = path.join(APP, file);
    if (action === "delete") fs.rmSync(p, { force: true });
    else {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, show(to, file));
    }
  }
  const stash = (file, suffix, content) => {
    const p = path.join(OUT, `${file}.${suffix}`);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, content ?? "");
    return path.relative(APP, p);
  };
  for (const c of report.conflicts) {
    const base = show(baseRef, c.file);
    const theirs = show(to, c.file);
    const ours = readOurs(c.file);
    c.base = stash(c.file, "base", base);
    c.theirs = stash(c.file, "theirs", theirs);
    if (base && theirs && ours) {
      // A 3-way merge draft with conflict markers where the edits overlap.
      const draft = stash(c.file, "merged", "");
      const oursCopy = stash(c.file, "ours", ours);
      try {
        execFileSync(
          "git",
          ["merge-file", "-p", "-L", "yours", "-L", baseLabel, "-L", to, oursCopy, c.base, c.theirs],
          {
            cwd: APP,
            stdio: ["ignore", fs.openSync(path.join(APP, draft), "w"), "ignore"],
          },
        );
        c.mergedCleanly = true;
      } catch (e) {
        c.mergedCleanly = false;
        c.conflictHunks = e.status;
      }
      c.draft = draft;
    }
  }
  for (const m of report.merged) {
    const base = show(baseRef, m.movedFrom ?? m.file);
    const theirs = show(to, m.file);
    const a = stash(m.file, "base", base);
    const b = stash(m.file, "theirs", theirs);
    let diff = "";
    try {
      execFileSync("git", ["diff", "--no-index", "--", a, b], { cwd: APP });
    } catch (e) {
      diff = e.stdout?.toString() ?? "";
    }
    m.upstreamDiff = stash(m.file, "upstream.diff", diff);
  }
  fs.mkdirSync(OUT, { recursive: true }); // with only safe changes, nothing above created it
  fs.writeFileSync(path.join(OUT, "report.json"), JSON.stringify(report, null, 2) + "\n");
}

// --- output ---
if (flag("json")) {
  console.log(JSON.stringify(report, null, 2));
} else {
  const line = (s) => console.log(s);
  line(`Template sync ${from} → ${to}${flag("apply") ? " (applied safe changes)" : " (dry run)"}`);
  if (baseNote) line(`  ${baseNote}`);
  line(`  safe to apply (you never changed these): ${report.safe.length}`);
  for (const s of report.safe)
    line(
      `    ${s.action.padEnd(6)} ${s.file}${s.formattingOnly ? "  (your copy differed only in formatting)" : ""}`,
    );
  line(`  need a decision (you changed them too): ${report.conflicts.length}`);
  for (const c of report.conflicts)
    line(
      `    ${c.file}: ${c.why}${c.mergedCleanly === true ? " (draft merged cleanly)" : c.mergedCleanly === false ? ` (draft has conflicts)` : ""}`,
    );
  line(`  merge upstream changes into your own copy: ${report.merged.length}`);
  for (const m of report.merged)
    line(`    ${m.file}${m.movedFrom ? `  (move your ${m.movedFrom} here first)` : ""}`);
  if (report.skipped.length) line(`  already up to date: ${report.skipped.length}`);
  if (flag("apply") && (report.conflicts.length || report.merged.length))
    line(`  Review material: .template-sync/ (delete it when done)`);
}
