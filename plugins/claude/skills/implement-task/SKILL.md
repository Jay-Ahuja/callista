---
name: implement-task
description: Parallel mode, step 2 — implement one task file inside its own worktree, staying within its owned paths and its own test environment.
argument-hint: <docs/tasks/NN-slug.md>
disable-model-invocation: true
---

**Only the user starts this skill.** If they didn't type its name, stop here and reply with the command to type.

**If AGENTS.md has no `Template:` line, this project isn't set up for Callista, so don't follow this skill.** If the user typed its name, tell them to type `/callista:bootstrap-project <idea>` first. Otherwise carry on with their request the way you would without it.

**If only `.claude/settings.json` is missing,** another agent set this project up. Run `node "${CLAUDE_SKILL_DIR}/../bootstrap-project/scripts/setup.mjs" --app .`, and tell the user what it added.

Task file: $ARGUMENTS

1. **Read and check your setup.**
   - Read the task file in full, then the commands in AGENTS.md, the Gotchas and the read-only context it lists.
   - Confirm you're in a worktree on a task branch (`git branch --show-current`), not main.
   - Install dependencies if this worktree has none yet.
   - Use **only** the port and database in the task's Environment section.
2. **Edit only the owned paths.** Owning a source file includes its test files. If you need to change anything outside them, or an agreed interface, stop and report it. Don't work around it.
   - Don't edit shared docs (progress, architecture, requirements). Put your notes, gotchas and assumptions in the Handoff section.
3. **Implement in small steps** with local commits.
   - Add unit tests for the acceptance criteria, and e2e tests for any UI.
   - For security or other important logic, prove the key test fails without the fix.
4. **Run the checks** and e2e from the Environment section, plus the task's own verification.
5. **Review.** Spawn the `callista:reviewer` subagent (a fresh agent that hasn't seen this conversation) with a brief: `git diff main...HEAD`, the task file, check results, e2e results and focus areas. Fix blockers and should-fixes.
   - **If you can't spawn a reviewer,** write "Self-reviewed only: independent review required" in the Handoff. `/callista:review-integrate` will review the branch regardless.
6. Fill in the Handoff section: commits, check and e2e results, review status, deviations, open issues, and notes for the shared docs. Commit it.

Don't merge, rebase onto main or push. Report: branch name, commits, check results, review status, anything blocked or out of scope.
