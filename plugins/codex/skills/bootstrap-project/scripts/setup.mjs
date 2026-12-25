#!/usr/bin/env node
// Adds the files Callista keeps in each app: instructions, rules, docs and the agent's settings. It ships inside the
// plugins, in the bootstrap-project skill (scripts/template/plugins.mjs puts it there, next to app-files/).
//
//   node setup.mjs --app <folder>
//
// It only adds what's missing. A file that exists is never changed: it's listed with the path of Callista's version.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
if (args.length !== 0 && !(args.length === 2 && args[0] === "--app")) {
  console.error("Usage: node setup.mjs --app <folder>");
  process.exit(2);
}
const APP = path.resolve(args[1] ?? ".");
const FILES = path.resolve(import.meta.dirname, "../app-files");

if (fs.existsSync(APP) && fs.realpathSync(APP) === fs.realpathSync(os.homedir())) {
  console.error("setup: this is your home folder. Make a folder for the app and run it there.");
  process.exit(1);
}

// Stored as dot-claude/settings.json.tmpl, so no agent working on Callista itself mistakes them for its own settings.
const target = (stored) =>
  stored
    .split(path.sep)
    .map((part) => part.replace(/^dot-/, "."))
    .join(path.sep)
    .replace(/\.tmpl$/, "");

const added = [];
const same = [];
const kept = [];
function add(source) {
  const file = target(path.relative(FILES, source));
  const to = path.join(APP, file);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  try {
    fs.copyFileSync(source, to, fs.constants.COPYFILE_EXCL);
    added.push(file);
  } catch (error) {
    if (error.code !== "EEXIST") throw error;
    const identical = fs.existsSync(to) && fs.readFileSync(to).equals(fs.readFileSync(source));
    if (identical) same.push(file);
    else kept.push(`${file}  compare with ${source}`);
  }
}
let failure;
try {
  for (const e of fs.readdirSync(FILES, { recursive: true, withFileTypes: true }))
    if (e.isFile()) add(path.join(e.parentPath, e.name));
} catch (error) {
  failure = error;
}
const list = (title, files) =>
  console.log([`${title}: ${files.length}`, ...files.sort().map((f) => `  ${f}`)].join("\n"));
list("added", added);
list("kept yours", kept);
console.log(`already there: ${same.length}`);
if (failure) {
  console.error(`setup: stopped before it was done. ${failure.message}`);
  process.exit(1);
}
