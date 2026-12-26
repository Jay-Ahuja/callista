// The commands Codex asks you about, and the ones it may run outside its sandbox. Two readers:
//   scripts/agent-files.mjs writes them to .codex/rules/git-guard.rules
//   git-guard.mjs uses them to tell whether Codex will ask. A hook can't ask in Codex, so anything that needs your
//   approval and wouldn't reach one of these rules is blocked, with a note to run it as a plain command.
// Codex matches the start of a command, so options that matter have to come first.
const why = {
  push: "Pushes to the remote.",
  discard: "Throws away uncommitted work.",
  remove: "Deletes a folder and everything in it.",
  publish: "Leaves your machine.",
};
const rule = (example, justification, length) => ({
  pattern: example.split(" ").slice(0, length),
  example,
  justification,
});

const HOSTS = [
  "vercel --prod",
  "vercel deploy --prod",
  "vercel --target production",
  "vercel --target=production",
  "vercel promote",
  "vercel rollback",
  "netlify deploy --prod",
  "fly deploy",
  "flyctl deploy",
  "wrangler deploy",
  "wrangler pages deploy",
  "firebase deploy",
  "railway up",
];
const DEPLOYS = [
  ...HOSTS,
  ...HOSTS.map((command) => `npx ${command}`),
  ...["npm", "pnpm", "yarn", "bun"].flatMap((pm) =>
    ["deploy", "deploy:prod", "deploy:production"].map((script) => `${pm} run ${script}`),
  ),
  "yarn deploy",
];

export const CODEX_PROMPT = [
  rule("git push origin main", why.push, 2),
  rule("git merge feature", "Merges a branch.", 2),
  rule("git rebase main", "Rewrites history.", 2),
  rule(
    "git update-ref refs/heads/feature HEAD~1",
    "Moves a branch or other ref, which can rewrite history.",
    2,
  ),
  rule("git reset --hard HEAD~1", why.discard, 3),
  rule("git reset --merge HEAD~1", why.discard, 3),
  rule("git reset --keep HEAD~1", why.discard, 3),
  rule("git clean -fd", why.discard, 2),
  rule("git restore src", why.discard, 2),
  rule("git checkout -- src/app.ts", why.discard, 3),
  rule("git checkout .", why.discard, 3),
  rule("git checkout -f main", why.discard, 3),
  rule("git switch -f main", why.discard, 3),
  rule("git switch --discard-changes main", why.discard, 3),
  rule("git stash drop", why.discard, 3),
  rule("git stash clear", why.discard, 3),
  rule("git branch -D old", "Force-deletes a branch.", 3),
  rule("git worktree remove --force task", why.discard, 4),
  rule("rm -r dist", why.remove, 2),
  rule("rm -R dist", why.remove, 2),
  rule("rm -rf dist", why.remove, 2),
  rule("rm -fr dist", why.remove, 2),
  rule("npm publish", why.publish, 2),
  rule("pnpm publish", why.publish, 2),
  rule("gh pr merge 3", why.publish, 3),
  rule("gh repo delete app", why.publish, 3),
  ...DEPLOYS.map((command) => rule(command, "Deploys to production.")),
];

// Codex keeps .git read-only in its sandbox. /build commits after each step, so these run outside it without asking.
export const CODEX_ALLOW = [
  rule("git add src", "Local and undoable.", 2),
  rule("git commit -m x", "Local; the pre-commit checks still run.", 2),
];
