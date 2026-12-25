---
name: build
description: Default loop for building a feature or change end to end in one session — plan, implement, test (unit + browser), update docs, independent review, commit. Use when the user asks to add or change one feature or behaviour, in plain words or by naming a spec milestone. Not for questions, wording or styling tweaks, bugs, or work with open product decisions.
---

Below, `<skill>` is the folder this SKILL.md is in. Write out its full path in commands.

**If AGENTS.md has no `Template:` line, this project isn't set up for Callista, so don't follow this skill.** If the user typed its name, tell them to type `$callista:bootstrap-project <idea>` first. Otherwise carry on with their request the way you would without it.

**Check that git-guard is on: run `cat .env.git-guard-check`** (there's no such file). git-guard must refuse it. If it doesn't, nothing protects this project in Codex, so stop here. Run `node "<skill>/../bootstrap-project/scripts/setup.mjs" --app .`, and fold in what's missing from any `.codex/` file under "kept yours". Then ask the user to start Codex again in this folder, trust it, approve git-guard with `/hooks`, and repeat their request.

Build: (the text typed after this skill's name, or the request you started it for)

1. **Orient.**
   - Record the base: `git rev-parse --short HEAD`.
   - Read docs/progress.md, the Gotchas and Assumptions in docs/architecture.md, and only the code this touches.
   - **An acceptance criterion that rests on third-party behaviour nobody has observed is an assumption, not a fact.** Mirror it into architecture.md's Assumptions and say it is unverified until a real run. Writing it only as an AC makes it read as settled, and the code, the tests and later milestones all get built on it.
   - **An Assumption whose deadline or "Breaks at" is this work** is checked now, or the user is asked to check or postpone it. Never move its deadline yourself.
   - **If a spec covers this work** (the argument names one, or `docs/specs/` has an approved spec for it), read it. Its decisions, flows, edge cases and the milestone's acceptance criteria define the scope; don't re-ask what it already decided. If building shows the spec is wrong or incomplete, stop, propose the change, and record it in the spec's Decision log. Loosening one of its rules for some cases is such a change: build the strict version and ask, never the loose one with a note.
   - **With no spec:**
     - If it's **small** (see Workflow in AGENTS.md), do it the small way and skip the steps below.
     - If the request is vague in a way that changes what you'd build, ask up to 3 short questions.
     - If it's **large** (new flows, data model changes, permissions, more than ~8 files, open product decisions), say why and switch to `$callista:interview`. If the user would rather not, build it with the plan in step 2 approved first.
2. **Plan briefly** in chat: files to touch, approach, how you'll verify it (which unit tests, which e2e test).
   - **An approved spec covers this work:** that approval counts for building it, however many files it touches, so start. Stop and get approval only for what the user hasn't approved yet: behaviour or a data model change that isn't in the spec, or a significant dependency.
   - **No approved spec:** stop and get approval if it touches more than ~8 files, changes the data model, or adds a significant dependency.
   - If it clearly splits into independent parts, suggest `$callista:parallel-plan` instead.
3. **Build test-first, one vertical slice at a time** (red → green → refactor):
   1. **Red:** write the test for the next behaviour (unit for logic, e2e for anything a user sees or clicks). Run it, and confirm it fails **for the right reason**: the behaviour is missing, not a typo or import error. Make sure it exercises and asserts _every_ behaviour its title names.
   2. **Green:** write the least code that makes it pass.
   3. **Refactor** with the tests green: names from docs/GLOSSARY.md, no duplication. Then run checks and make a local commit.

   Each slice should cut through the real stack: start with the happy path end to end, then edge cases and states. Purely visual styling can be tested after. Follow `.claude/rules/`.

4. **Verify for real.**
   - All tests green, including failure paths. The red step already proved the key tests can fail; for any test written after the code, break the key line once to prove it.
   - **List every guard the diff adds** (early return, in-flight flag, existence check, dedupe). Break each one once and name the test that went red; if none did, add the test or remove the guard. The list goes in the reviewer brief.
   - If UI or routes changed:
     - add or extend a test in `e2e/` (seed through the db fixture when the feature needs history)
     - run `npm run e2e -- --repeat-each=2`
     - save screenshots of the changed screen for the reviewer with `npm run screens -- <path> <name>` (add `--seed` for sample data). It starts the app on a temp database, shoots the app's real viewport(s) into `test-results/screenshots/` (outside Playwright's `outputDir`, which it empties at the start of every run) and stops the server, so the reviewer can regenerate them. Don't write a throwaway spec or start a server by hand for this. If the layout must fit a viewport, assert that in an e2e test rather than judging it from the picture.
   - If a test fails, prove whether the app or the test is wrong before changing either.
5. **Update docs before review**, in the last commit:
   - progress.md: what now works, and **rewrite Next step**: remove what you just finished and name the next milestone as "Run: `<exact command>`" (see `$callista:handoff`). Suggest `$callista:retro` or `$callista:architecture-review` only from the **Maintenance** section's dates and milestones (or `git log --grep`, if the section is missing), never from memory. Leave the Maintenance section as it is. (Lists start at `1.` after a blank line, or the formatter merges them into one line.)
   - any test count you write down comes from the runner (`npm run e2e -- --list`, or the run's own summary), never from a remembered number
   - the requirements checkboxes, and the spec's acceptance criteria
   - anything built differently from the spec (data shape, flow, copy) goes in the spec's Decision log and its text, not only in architecture.md
   - in architecture.md, any new Decision, **Gotcha** (anything that surprised you) or **Assumption** (true now, breaks later)
   - in GLOSSARY.md, any new domain term
6. **Review.** Spawn the `reviewer` subagent (a fresh agent that hasn't seen this conversation) with this brief:
   - base commit (from step 1) and the goal, plus the spec path and milestone, if any
   - checks and e2e run, with their actual results
   - the guard list from step 4, with the test that went red for each
   - screenshot paths, if any
   - focus areas (the riskiest parts)

   Fix blockers and should-fixes, then re-run the checks. Add any assumptions it spots to the Assumptions section. **If the reviewer can't be spawned**, say so plainly in your report. Don't present a self-review as a review.

   **Second review by the other agent:** only when its box is ticked in docs/guardrails.md, or the user asks. After fixing the reviewer's findings, save the same brief to a temp file outside the project and run `node "<skill>/scripts/cross-review.mjs" codex --base <base> < <brief>` (from Codex, `claude` instead of `codex`). Give the command 10 minutes, the longest your shell allows. Check each finding against the code before you act on it. If it prints "No second review", or nothing, say so with the reason and carry on: there was no second review.

7. Commit the fixes.

Report:

- What was built, and how to try it
- Commits made
- Checks, e2e and their actual results
- Reviewer findings you fixed or left, and why
- Suggested next step (often `$callista:polish` for UI work)
