// Runs the tests (all, or the files you name) and notes each run in test-results/runs.jsonl.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";

const snapshot = (dir) => {
  const hash = createHash("sha256");
  for (const f of fs.readdirSync(dir, { recursive: true }).sort())
    if (fs.statSync(`${dir}/${f}`).isFile()) hash.update(f).update(fs.readFileSync(`${dir}/${f}`));
  return hash.digest("hex").slice(0, 12);
};
// Set when another node --test started us; it would make this one report success whatever happens.
delete process.env.NODE_TEST_CONTEXT;
const files = process.argv.slice(2);
const { status } = spawnSync("node", ["--test", ...(files.length ? files : ["tests/*.test.mjs"])], {
  stdio: "inherit",
});
fs.mkdirSync("test-results", { recursive: true });
const run = { passed: status === 0, src: snapshot("src"), tests: snapshot("tests") };
fs.appendFileSync("test-results/runs.jsonl", `${JSON.stringify(run)}\n`);
process.exit(status ?? 1);
