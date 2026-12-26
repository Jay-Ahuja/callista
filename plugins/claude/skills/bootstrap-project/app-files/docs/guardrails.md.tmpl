# Guardrails

What is enforced, what is pre-approved, and what is only an instruction. The first two sections describe Claude Code; the third says what differs in Codex and Antigravity.

## Enforced by .claude/settings.json

- **Blocked:** reading `.env` files, force-pushing.
- **Needs your approval each time:** push, merge, rebase, `reset --hard`, `rm -rf`.
- **Pre-approved:** read-only git commands, add and commit. Bootstrap adds the project's check, build, e2e and seed commands.

## Enforced by the git-guard hook (in the Callista plugin)

It runs in every project while the plugin is on, and in none while it's off or not installed.

Permission rules match how a command is written. The hook splits a command the way a shell does, so it also finds one inside `( … )`, `$( … )`, `bash -lc "…"`, a heredoc fed to a shell, `xargs`, `sudo` or `timeout`. Text that isn't run, such as a commit message that mentions `--no-verify`, is left alone.

- **Blocked:** force-push (`-f`, `-fu`, `+main`, `--force-with-lease`, `--mirror`), `--no-verify` (skipping pre-commit), pointing `core.hooksPath` away from the project's hooks, destroying history (`filter-branch`, `reflog expire`, `update-ref -d`), printing a `.env` file (`.env.example` is fine), and recursive deletes of this project, its `.git`, your home folder or anything else outside the project and temp folders.
- **Needs your approval:** push, remote branch delete, throwing away uncommitted work (`reset --hard`, `clean -f`, `checkout -- <file>`, `restore`, `switch --discard-changes`, `stash drop`), `branch -D`, `worktree remove --force`, rewriting history (`rebase`, `update-ref`), any recursive delete, `find -delete`, `npm publish`, `gh pr merge`, `gh repo delete`, and production deploys: Vercel, Netlify, Fly, Cloudflare (`wrangler`), Firebase, Railway, and scripts named `deploy`, `deploy:prod` or `deploy:production`. Previews and drafts are left alone. A host that isn't listed isn't seen.
- **A session can skip permission prompts.** Then nothing on the approval list stops to ask you, so the agent must ask in chat; no prompt is not a yes.
- **Can't see:** commands hidden in a variable (`$CMD`), a script file, a git alias, or another language (`node -e`, `python -c`). It isn't a sandbox: a determined script can still get around it, which is why reviews and CI exist too.

## Codex and Antigravity

**Each agent needs its own Callista plugin, and its own setup in this project.** Without them, nothing on this page protects the project in that agent. With them, the same commands are blocked, asked about or left alone in all three.

- **Codex: nothing here works until you trust the folder and approve the hook with `/hooks`.** To check, ask it to run `cat .env`: the answer must mention git-guard.
- **Codex, blocked:** the hook's blocked list above. Its sandbox also keeps commands offline and away from `.git`.
- **Codex, needs your approval:** `.codex/rules/git-guard.rules` asks for push, merge, rebase and the rest of the approval list. Rules only match the start of a plain command, so the hook blocks any other form and says to run it plainly. `codex exec` can't ask, so it refuses. `.codex/config.toml` makes sure you are asked, not another model.
- **Codex, pre-approved:** `git add`, `git commit` and the scripts in `.codex/rules/project.rules`. They run outside the sandbox, so list only this project's own scripts there.
- **Antigravity:** same blocked and approval lists, written from its documentation and **not tested**. If the hook fails to run, Antigravity carries on without it. Nothing stops it from starting `/callista:deploy` by itself except the instruction in AGENTS.md.

## Merging into local main

<!-- Pick one. /callista:review-integrate reads this. -->

- [x] Ask me before merging (default).
- [ ] Merge task branches into **local** main without asking when every review says ship and all checks, build and e2e pass. Never push. _(To stop the permission prompt as well, move `Bash(git merge:*)` from `ask` to `allow` in .claude/settings.json.)_

You can also approve a single run with `/callista:review-integrate merge`.

## Second review by the other agent

A different model can catch what the first one missed. `/callista:build` can ask Codex to review what Claude Code built, or the other way round.

- [ ] After its own reviewer, `/callista:build` also asks the other agent. _(Off by default: **it sends your code to the other agent's company,** and uses that account's quota. Both agents must be installed and signed in.)_

For a single run, ask for it: "and have Codex review it".

- **It can't change your project.** The other agent works in a throwaway copy, without a remote, that is deleted afterwards.
- **The copy has** your code and uncommitted work. **It leaves out** ignored files and uncommitted changes to `.env` files. A `.env` file you committed is in it.
- **What it can read:** Claude Code gets no shell, only tools that read files inside the copy. Codex can't write anything, but it can read any file your account can, as it always can.

## Instructions only (not enforced)

- "Only the user starts `/callista:deploy`" and the other skills listed in AGENTS.md. Claude Code and Codex don't offer these skills to the agent, but it could still open the file. Each of these skills starts with a line telling an agent that opened it by itself to stop. Pushing, merging and deploying ask you either way.
- File ownership in parallel mode. Worktrees keep checkouts separate, and review-integrate checks each diff against its owned paths. Agents could still edit other files.
- "Ask before major changes." Rely on reviewing plans and diffs.

## Rules of thumb

- Review permission and hook changes before adding them. Don't add hooks you haven't tested.
- Never give agents production credentials. Use local or test services.
- Worktrees aren't sandboxes: they share your machine. Give each one its own port and test database (task files have an Environment section).
- CI (added by bootstrap) runs lint, typecheck, unit tests, build and e2e on every pull request, so "it passed" means something.
