---
name: handoff
description: End-of-session save point — record verified state and the next step in docs/progress.md so a fresh session can pick up instantly. Use when the user is done for the day or is about to switch projects.
---

Below, `<skill>` is the folder this SKILL.md is in. Write out its full path in commands.

**If AGENTS.md has no `Template:` line, this project isn't set up for Callista, so don't follow this skill.** If the user typed its name, tell them to type `$callista:bootstrap-project <idea>` first. Otherwise carry on with their request the way you would without it.

**Check that git-guard is on: run `cat .env.git-guard-check`** (there's no such file). git-guard must refuse it. If it doesn't, nothing protects this project in Codex, so stop here. Run `node "<skill>/../bootstrap-project/scripts/setup.mjs" --app .`, and fold in what's missing from any `.codex/` file under "kept yours". Then ask the user to start Codex again in this folder, trust it, approve git-guard with `/hooks`, and repeat their request.

1. Run `git status` and `git log --oneline -10`. Note any uncommitted work and ask whether to commit it. Run `git worktree list` and mention any leftover worktrees.
2. Run the checks and e2e from AGENTS.md so the state you record is verified, not assumed.
3. Rewrite docs/progress.md (replace, don't append) with:
   - **Working now:** verified features (short)
   - **In progress:** what's half-done, on which branch
   - **Blockers / known bugs**, and decisions waiting on the user
   - **Next step:** one concrete action, written as "Run: `<exact command>`" on its own line (e.g. `$callista:build docs/specs/02-sharing.md milestone 2`), followed by what it covers. "Continue" in a fresh session starts it, so it has to make sense without this conversation. For a skill only the user starts (listed in AGENTS.md), write "Type:" instead of "Run:". **If any Assumption in docs/architecture.md breaks in the next step** (e.g. deploying, adding users), name it here.
   - **Last checked:** date, commit hash, check and e2e results
   - **Maintenance:** copy it over unchanged. Only $callista:retro and $callista:architecture-review write it. Suggest `$callista:retro` or `$callista:architecture-review` only from its dates and milestones (or `git log --grep`, if the section is missing), never from memory.
4. Update docs/architecture.md only if the structure, a decision, a Gotcha or an Assumption changed.

Keep it under ~45 lines. Put a blank line before every list and start numbered lists at `1.`, or the formatter merges them into one line. No secrets, no copy of git history.
