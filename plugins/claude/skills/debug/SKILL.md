---
name: debug
description: Find and fix a bug methodically — reproduce, locate the root cause with evidence, lock it in with a test that fails, fix, verify, record the gotcha. Use when the user reports something broken, wrong or failing, in plain words or with an error.
argument-hint: <symptom, error message or steps>
---

**If AGENTS.md has no `Template:` line, this project isn't set up for Callista, so don't follow this skill.** If the user typed its name, tell them to type `/callista:bootstrap-project <idea>` first. Otherwise carry on with their request the way you would without it.

**If only `.claude/settings.json` is missing,** another agent set this project up. Run `node "${CLAUDE_SKILL_DIR}/../bootstrap-project/scripts/setup.mjs" --app .`, and tell the user what it added.

Bug: $ARGUMENTS

1. **Reproduce.** Make it fail on purpose: a failing unit test, an e2e test, or a command. For UI bugs, write the e2e test first. If you can't reproduce it, say what you tried and ask for the missing detail before changing any code.
2. **Find out which side is wrong.** If the failing thing is a test, prove whether the app or the test is wrong. Use a screenshot, the DOM, logs or computed styles.
3. **Locate the root cause.** Read the code path. Form a hypothesis, then confirm it with evidence: a log, a minimal repro, or the framework's own source or docs when the behavior is surprising. Don't guess and patch.
4. **Lock it in.** Keep the reproducing test, and confirm it fails before the fix.
5. **Fix the root cause**, not the symptom. Keep the fix minimal.
6. **Verify.**
   - The new test passes, the original repro is fixed, and all checks and e2e pass.
   - Search for the same pattern elsewhere and fix those too.
7. **Record and commit.**
   - Add a line to Gotchas in docs/architecture.md if the cause was a framework or library behavior.
   - Update docs/progress.md if this was a known bug.
   - Commit with a message that explains the cause.

Report: the root cause in one or two sentences with its evidence, the fix, the test added (and that it failed before), the check results, and any similar spots found.
