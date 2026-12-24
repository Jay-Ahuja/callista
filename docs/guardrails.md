# Guardrails

What is enforced, what is pre-approved, and what is only an instruction.

## Enforced by .claude/settings.json

- **Blocked:** reading `.env` files, force-pushing.
- **Needs your approval each time:** push, merge, rebase, `reset --hard`, `rm -rf`.
- **Pre-approved:** read-only git commands, add and commit. Bootstrap adds the project's check, build, e2e and seed commands.

## Enforced by the git-guard hook (.claude/hooks/git-guard.mjs)

Permission rules match how a command is written. The hook splits a command the way a shell does, so it also finds one inside `( … )`, `$( … )`, `bash -lc "…"`, a heredoc fed to a shell, `xargs`, `sudo` or `timeout`. Text that isn't run, such as a commit message that mentions `--no-verify`, is left alone.

- **Blocked:** force-push (`-f`, `-fu`, `+main`, `--force-with-lease`, `--mirror`), `--no-verify` (skipping pre-commit), pointing `core.hooksPath` away from the project's hooks, destroying history (`filter-branch`, `reflog expire`), printing a `.env` file (`.env.example` is fine), and recursive deletes of this project, its `.git`, your home folder or anything else outside the project and temp folders.
- **Needs your approval:** push, remote branch delete, throwing away uncommitted work (`reset --hard`, `clean -f`, `checkout -- <file>`, `restore`, `switch --discard-changes`, `stash drop`), `branch -D`, `worktree remove --force`, `rebase`, any recursive delete, `find -delete`, `npm publish`, `gh pr merge`, `gh repo delete`, `vercel --prod`.
- **Can't see:** commands hidden in a variable (`$CMD`), a script file, a git alias, or another language (`node -e`, `python -c`). It isn't a sandbox: a determined script can still get around it, which is why reviews and CI exist too.

## Merging into local main

<!-- Pick one. /review-integrate reads this. -->

- [x] Ask me before merging (default).
- [ ] Merge task branches into **local** main without asking when every review says ship and all checks, build and e2e pass. Never push. _(To stop the permission prompt as well, move `Bash(git merge:*)` from `ask` to `allow` in .claude/settings.json.)_

You can also approve a single run with `/review-integrate merge`.

## Instructions only (not enforced)

- File ownership in parallel mode. Worktrees keep checkouts separate, and review-integrate checks each diff against its owned paths. Agents could still edit other files.
- "Ask before major changes." Rely on reviewing plans and diffs.

## Rules of thumb

- Review permission and hook changes before adding them. Don't add hooks you haven't tested.
- Never give agents production credentials. Use local or test services.
- Worktrees aren't sandboxes: they share your machine. Give each one its own port and test database (task files have an Environment section).
- CI (added by bootstrap) runs lint, typecheck, unit tests, build and e2e on every pull request, so "it passed" means something.
