// Tests for the git-guard PreToolUse hook. Run: node --test tests/template/*.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";

const HOOK = path.resolve(import.meta.dirname, "../../.claude/hooks/git-guard.mjs");
const CWD = "/Users/someone/my-app";

function runHook(input) {
  return new Promise((resolve, reject) => {
    const p = spawn("node", [HOOK], { stdio: ["pipe", "pipe", "inherit"] });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.on("error", reject);
    p.on("close", (status) => resolve({ status, out }));
    p.stdin.end(input);
  });
}
const ask = async (command, cwd = CWD) => {
  const r = await runHook(JSON.stringify({ tool_name: "Bash", tool_input: { command }, cwd }));
  assert.equal(r.status, 0, "the hook always exits 0 and answers in JSON");
  return r.out ? JSON.parse(r.out).hookSpecificOutput : { permissionDecision: "none" };
};

// [command, expected: deny | ask | none]
const groups = {
  "plain git": [
    ["git status", "none"],
    ["git diff main...HEAD", "none"],
    ["git commit -m 'feat: x'", "none"],
    ["git log --oneline -5", "none"],
    ["git log -n 5", "none"],
    ["git push", "ask"],
    ["git push origin main", "ask"],
    ["git -C . push", "ask"],
    ["git -c user.name=x push origin main", "ask"],
    ["cd app && git push", "ask"],
    ["npm test; git push", "ask"],
    ["GIT_TRACE=1 git push", "ask"],
    ["/usr/bin/git push", "ask"],
    ["git push --force", "deny"],
    ["git push -f origin main", "deny"],
    ["git push -fu origin main", "deny"],
    ["git push origin +main", "deny"],
    ["git push --force-with-lease", "deny"],
    ["git push --mirror", "deny"],
    ["git -C repo push --force", "deny"],
    ["git push origin :old-branch", "ask"],
    ["git push --no-verify", "deny"],
    ["git commit --no-verify -m x", "deny"],
    ["git commit --no-verif -m x", "deny"], // git accepts shortened long options
    ["git commit -nm x", "deny"],
    ["git commit -an -m x", "deny"],
    ["git commit -am 'fix'", "none"],
    ["git reset --hard HEAD~1", "ask"],
    ["git reset --soft HEAD~1", "none"],
    ["git clean -fd", "ask"],
    ["git clean -n", "none"],
    ["git clean -nfd", "none"], // a dry run
    ["git branch -D old", "ask"],
    ["git branch -d merged", "none"],
    ["git rebase main", "ask"],
    ["git update-ref refs/heads/feature HEAD~1", "ask"],
    ["git update-ref -m 'move it' refs/heads/feature abc123 def456", "ask"],
    ["git update-ref -mdone refs/heads/feature abc123", "ask"], // a message, not -d
    ["git update-ref --no-deref HEAD abc123", "ask"],
    ["git -C . update-ref --stdin", "ask"],
    ["git update-ref -d refs/heads/feature", "deny"],
    ["git update-ref --no-deref -d refs/heads/feature", "deny"],
    ["git show-ref refs/heads/feature", "none"],
    ["git filter-branch --all", "deny"],
    ["git reflog", "none"],
    ["git reflog expire --expire=now --all", "deny"],
  ],
  "discarding work": [
    ["git checkout main", "none"],
    ["git checkout -b feature", "none"],
    ["git checkout -- .", "ask"],
    ["git checkout .", "ask"],
    ["git checkout -- src/app.ts", "ask"],
    ["git checkout -f main", "ask"],
    ["git restore src", "ask"],
    ["git restore --staged src", "none"],
    ["git restore --staged --worktree src", "ask"],
    ["git switch main", "none"],
    ["git switch -c feature", "none"],
    ["git switch --discard-changes main", "ask"],
    ["git stash", "none"],
    ["git stash pop", "none"],
    ["git stash drop", "ask"],
    ["git stash clear", "ask"],
    ["git worktree remove ../task", "none"],
    ["git worktree remove --force x", "ask"],
  ],
  "turning the commit hooks off": [
    ["git -c core.hooksPath=/dev/null commit -m x", "deny"],
    ["git -c CORE.HOOKSPATH= commit -m x", "deny"],
    ["git config core.hooksPath /dev/null", "deny"],
    ["git config set core.hooksPath /dev/null", "deny"],
    ["git config --unset core.hooksPath", "deny"],
    ["git config core.hooksPath", "none"], // reading it
    ["git config --get core.hooksPath", "none"],
    ["git config core.hooksPath .githooks || true", "none"], // what the prepare script runs
    ["git config user.name x", "none"],
    ["git --config-env=core.hooksPath=X commit -m x", "deny"],
  ],
  "hidden inside shell syntax": [
    ["(git push --force)", "deny"],
    ["echo $(git push --force)", "deny"],
    ['echo "result: $(git push --force)"', "deny"],
    ["`git push -f`", "deny"],
    ["cat <(git push -f)", "deny"],
    ["git status & git push --force", "deny"],
    ["git status\ngit push --force", "deny"],
    ["if true; then git push --force; fi", "deny"],
    ["for r in a b; do git push -f $r; done", "deny"],
    ["{ git push --force; }", "deny"],
    ["! git push --force", "deny"],
    ["git \\\n push --force", "deny"],
    ["git pu\\sh --force", "deny"],
    ["git 'push' \"--force\"", "deny"],
    ["git push 2>&1 --force", "deny"],
    ["git push >/dev/null -f &>log", "deny"],
    ["case x in a) git push -f;; esac", "deny"],
    ["f() { git push -f; }; f", "deny"],
    ['echo "${x:-$(git push -f)}"', "deny"],
    ["((git push -f); ls)", "deny"], // two subshells, not arithmetic (bash 3.2 and zsh both run them)
    ["((git push -f); (ls))", "deny"],
    ["((ls) && (git push -f))", "deny"],
    ["echo $(( (1 + 2) * (3 << 1) ))", "none"],
    ["((git push -f", "deny"],
    ["echo $((1 << 2))\ngit push -f", "deny"], // a shift, not a heredoc that swallows the next line
    ["((x = 1 << 2))\ngit push -f", "deny"],
    ["echo $((1 + $(git push -f)))", "deny"],
    ["echo it\\'s; git push -f", "deny"],
    ["echo a#b; git push -f", "deny"],
    ["# don't\ngit push -f", "deny"],
    ["cat <<-EOF\n\tx\n\tEOF\ngit push -f", "deny"],
    ["cat <<A <<B\n1\nA\n2\nB\ngit push -f", "deny"],
  ],
  "run by another program": [
    ["bash -c 'git push --force'", "deny"],
    ['sh -c "git push"', "ask"],
    ["/bin/zsh -c 'rm -rf dist'", "ask"],
    ["bash -lc 'git push --force'", "deny"],
    ["bash -ec 'git push --force'", "deny"],
    ["bash -o pipefail -c 'git push --force'", "deny"],
    ["bash -c \"bash -c 'git push --force'\"", "deny"],
    ["bash <<'EOF'\ngit push --force\nEOF", "deny"],
    ["bash <<< 'git push --force'", "deny"],
    ["echo 'git push --force' | sh", "deny"],
    ["cat <<EOF | sh\ngit push --force\nEOF", "deny"],
    ["eval 'git push --force'", "deny"],
    ["echo x | xargs git push --force", "deny"],
    ["echo x | xargs -n 1 git push --force", "deny"],
    ["env -i git push --force", "deny"],
    ["env -u HOME A=1 git push --force", "deny"],
    ["sudo -u me git push --force", "deny"],
    ["timeout 60 git push --force", "deny"],
    ["timeout -k 5 60 git push --force", "deny"],
    ["nice -n 5 git push --force", "deny"],
    ["command git push --force", "deny"],
    ["command -v git push", "none"],
    ["sudo -u me -- git push -f", "deny"],
    ["bash --rcfile x -c 'git push -f'", "deny"],
    ["bash 2>/dev/null <<'EOF'\ngit push -f\nEOF", "deny"],
    ["bash scripts/deploy-wizard.sh --dry-run", "none"],
  ],
  "only text, never run": [
    ["echo 'git push' > notes.txt", "none"],
    ["git commit -m 'never git push --force'", "none"],
    ["git commit -m 'never use --no-verify'", "none"],
    ["git commit -m 'fix -n flag'", "none"],
    ["git commit -m '-n'", "none"],
    ["git commit -m 'docs: explain; git push -f is blocked'", "none"],
    ["git commit -m 'a && git push --force'", "none"],
    ["git commit --message='x --no-verify' -a", "none"],
    [
      "git commit -m \"$(cat <<'EOF'\nfix: guard\n\ngit push --force; don't use --no-verify\nEOF\n)\"",
      "none",
    ],
    ["cat > notes.md <<'EOF'\ngit push --force\nrm -rf /\nEOF", "none"],
    ["cat > notes.md <<'EOF'\nrun $(git push --force)\nEOF", "none"], // a quoted heredoc runs nothing
    ["cat > notes.md <<'EOF'\ntext\nEOF\ngit push --force", "deny"], // the line after the heredoc does run
    ["cat <<EOF\n$(git push --force)\nEOF", "deny"], // an unquoted heredoc runs its substitutions
    ["grep -rn 'x && git push --force' docs", "none"],
    ["npm test # then; git push --force", "none"],
    ["git commit -F - <<'EOF'\n--no-verify\nEOF", "none"],
    ["git commit -Snokey -m x", "none"], // -S<key>, not -n
    ["[[ $a =~ ^(x|y)$ ]] && echo ok", "none"],
    ["git log --grep='rm -rf /'", "none"],
  ],
  "deleting files": [
    ["rm -rf node_modules", "ask"],
    ["rm -fr .next", "ask"],
    ["rm -r -f dist", "ask"],
    ["rm -r src", "ask"], // without a terminal, -r alone deletes just the same
    ["rm --recursive src", "ask"],
    ["rm -rf *", "ask"],
    ["rm -f file.txt", "none"],
    ["rm -- -r", "none"],
    ["rm -rf /", "deny"],
    ["rm -rf /*", "deny"],
    ["rm -rf ~", "deny"],
    ["rm -rf ~/Documents", "deny"],
    ["sudo rm -rf $HOME", "deny"],
    ['rm -rf "${HOME}/x"', "deny"],
    ["rm -rf /Users/someone/other-app", "deny"],
    ["rm -rf .git", "deny"],
    ["rm -rf ./.git/", "deny"],
    ["rm -rf .", "deny"],
    ["rm -rf ./", "deny"],
    ["rm -rf ..", "deny"],
    ["rm -rf ../..", "deny"],
    [`rm -rf ${CWD}`, "deny"],
    [`rm -rf ${CWD}/.git`, "deny"],
    [`rm -rf ${CWD}/dist`, "ask"],
    ["rm -rf /tmp", "deny"],
    ["rm -rf /tmp/clone-check", "ask"], // bootstrap and /retro delete their temp clones
    [`rm -rf ${path.join(os.tmpdir(), "template-pr-x")}`, "ask"],
    ["rm -rf /tmp/../Users/someone", "deny"],
    ["find . -name '*.log'", "none"],
    ["find . -delete", "ask"],
    ["find . -name x -exec rm -rf {} +", "ask"],
    ["find . -name x -exec grep y {} \\;", "none"],
    ["ls | xargs rm -rf", "ask"],
  ],
  "reading secrets": [
    ["cat .env", "deny"],
    ["head -5 .env.local", "deny"],
    ["cat ./config/.env.production", "deny"],
    ["cat < .env", "deny"],
    ["while read l; do echo $l; done < .env", "deny"],
    ["cat .env.example .env", "deny"],
    ["grep . .env", "deny"],
    ["grep -e KEY .env", "deny"],
    ["sed -n 1p .env", "deny"],
    ["cat .env*", "deny"],
    ["cat .env.example", "none"],
    ["cp .env.example .env", "none"],
    ["grep .env .gitignore", "none"], // searching FOR the text .env
    ["grep -rn '.env' docs", "none"],
    ["node --env-file=.env app.mjs", "none"], // uses it, doesn't print it
    ["ls -la .env", "none"],
  ],
  "leaves your machine": [
    ["gh pr view 3", "none"],
    ["gh pr merge 3", "ask"],
    ["gh repo view x", "none"],
    ["gh repo delete x --yes", "ask"],
    ["npm publish", "ask"],
    ["npm run publish-docs", "none"],
    ["pnpm publish", "ask"],
    ["vercel env ls", "none"],
    ["vercel --prod", "ask"],
    ["npx vercel deploy --prod", "ask"],
    ["vercel", "none"], // a preview
    ["vercel --target production", "ask"],
    ["vercel --target=production", "ask"],
    ["vercel --target preview", "none"],
    ["vercel promote my-app.vercel.app", "ask"],
    ["vercel rollback", "ask"],
    ["netlify deploy", "none"], // a draft
    ["netlify deploy --prod", "ask"],
    ["netlify deploy -p", "ask"],
    ["fly deploy", "ask"],
    ["fly logs", "none"],
    ["flyctl deploy --remote-only", "ask"],
    ["npx wrangler deploy", "ask"],
    ["wrangler pages deploy dist", "ask"],
    ["wrangler dev", "none"],
    ["firebase deploy --only hosting", "ask"],
    ["firebase emulators:start", "none"],
    ["railway up", "ask"],
    ["npm run deploy", "ask"],
    ["pnpm run deploy:prod", "ask"],
    ["yarn deploy", "ask"],
    ["npm run deploy:preview", "none"],
    ["npm run build", "none"],
  ],
};

for (const [group, cases] of Object.entries(groups))
  test(group, { concurrency: 4 }, async (t) => {
    await Promise.all(
      cases.map(([command, want]) =>
        t.test(`${want.padEnd(4)}  ${JSON.stringify(command)}`, async () =>
          assert.equal((await ask(command)).permissionDecision, want),
        ),
      ),
    );
  });

test("the reason quotes the command that was found, not the whole script", async () => {
  const r = await ask("npm test && git push --force origin main && echo done");
  assert.match(r.permissionDecisionReason, /^git-guard: "git push --force origin main" force-pushes/);
});

test("a project that lives in a temp folder is protected like any other", async () => {
  const app = "/tmp/clones/app";
  assert.equal((await ask("rm -rf /tmp/clones/app", app)).permissionDecision, "deny");
  assert.equal((await ask("rm -rf /tmp/clones", app)).permissionDecision, "deny");
  assert.equal((await ask("rm -rf /tmp/other", app)).permissionDecision, "ask");
  assert.equal((await ask("rm -rf /tmp/other/.git", app)).permissionDecision, "ask"); // a temp clone's
});

test("malformed input is ignored, never blocks", async () => {
  const r = await runHook("not json");
  assert.equal(r.status, 0);
  assert.equal(r.out, "");
});

test("unfinished shell syntax doesn't hide a command or crash", async () => {
  assert.equal((await ask("git push --force 'unclosed")).permissionDecision, "deny");
  assert.equal((await ask("echo $(git push --force")).permissionDecision, "deny");
  assert.equal((await ask("cat <<EOF\nno end")).permissionDecision, "none");
});

test("nesting too deep to follow asks instead of passing", async () => {
  const deep = "$(".repeat(40) + "git push --force" + ")".repeat(40);
  assert.equal((await ask(`echo ${deep}`)).permissionDecision, "ask");
});
