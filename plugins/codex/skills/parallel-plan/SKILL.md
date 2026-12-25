---
name: parallel-plan
description: Parallel mode, step 1 — split a feature into independent tasks with owned files and separate test environments so 2–3 agents can build them in worktrees without colliding.
---

**Only the user starts this skill.** If they didn't type its name, stop here and reply with the command to type.

Below, `<skill>` is the folder this SKILL.md is in. Write out its full path in commands.

**If AGENTS.md has no `Template:` line, this project isn't set up for Callista, so don't follow this skill.** If the user typed its name, tell them to type `$callista:bootstrap-project <idea>` first. Otherwise carry on with their request the way you would without it.

**Check that git-guard is on: run `cat .env.git-guard-check`** (there's no such file). git-guard must refuse it. If it doesn't, nothing protects this project in Codex, so stop here. Run `node "<skill>/../bootstrap-project/scripts/setup.mjs" --app .`, and fold in what's missing from any `.codex/` file under "kept yours". Then ask the user to start Codex again in this folder, trust it, approve git-guard with `/hooks`, and repeat their request.

Feature: (the text typed after this skill's name, or the request you started it for)

1. Read docs/progress.md, docs/architecture.md, the feature's spec in `docs/specs/` and the relevant code.
   - Steps marked `‖` in the spec's milestones are candidates for parallel tasks.
   - Each task's acceptance criteria come from the spec.
   - With no approved spec for a feature this big, recommend `$callista:interview` first.
2. **Check that it really splits.** Look for shared hotspots: schema/migrations, shared types, routing/nav, the root route, root layout, package manifests and config. If the parts can't avoid editing the same files, say so and recommend `$callista:build` instead. That's a fine outcome.
3. **Do the shared work first** (task 0) and commit it on main before splitting. That covers schema migrations, shared types, interfaces between parts, and route moves. **If it changes the data model, verify that an existing database with real data upgrades cleanly**, using a copy seeded with the previous version.
4. **Split into 2–3 tasks.** Each one finishes in one session, owns a disjoint set of paths and has its own acceptance criteria.
   - Owning `x.ts` also owns its tests (`x.test.ts`, `x.spec.ts`).
   - No task owns shared docs (progress.md, architecture.md, requirements.md). Tasks put their notes in their Handoff section, and `$callista:review-integrate` moves them into the shared docs.
5. Write the plan in chat: tasks, owned paths, dependencies, the interfaces between them, and each task's environment. **Wait for approval.**
6. After approval, write `docs/tasks/<NN>-<slug>.md` for each task from <skill>/references/task-template.md. Fill in the **Environment** section with a unique port, a separate database path and the e2e command. Commit the task files, plus task 0, to main.

Finish with the exact commands to launch each task in its own terminal:

```sh
claude --worktree <slug>       # Claude Code
codex --worktree               # Codex
# any other agent: git worktree add ../<app>-<slug> -b <slug>, then start it in that folder
# then inside that session:
$callista:implement-task docs/tasks/<NN>-<slug>.md
```
