---
name: retro
description: After a session or milestone, find what slowed the work down or let bugs through, and propose concrete fixes to the environment (Gotchas, rules, skills, settings, test harness), most severe first. Applies this app's fixes, and opens a pull request on the template repo for the fixes every app needs.
---

**Only the user starts this skill.** If they didn't type its name, stop here and reply with the command to type.

Below, `<skill>` is the folder this SKILL.md is in. Write out its full path in commands.

**If AGENTS.md has no `Template:` line, this project isn't set up for Callista, so don't follow this skill.** If the user typed its name, tell them to type `$callista:bootstrap-project <idea>` first. Otherwise carry on with their request the way you would without it.

**Check that git-guard is on: run `cat .env.git-guard-check`** (there's no such file). git-guard must refuse it. If it doesn't, nothing protects this project in Codex, so stop here. Run `node "<skill>/../bootstrap-project/scripts/setup.mjs" --app .`, and fold in what's missing from any `.codex/` file under "kept yours". Then ask the user to start Codex again in this folder, trust it, approve git-guard with `/hooks`, and repeat their request.

Retro on: (the text typed after this skill's name, or the request you started it for)

The goal isn't a diary. It's to change the environment so the same problem can't cost time again.

## 1. Gather evidence (read-only)

Start by checking the template version in AGENTS.md against the template's CHANGELOG, if you can reach it. A problem the template has already fixed isn't a new proposal: a fix to a skill or the reviewer comes with an update of the plugin, and any other becomes "copy the template's fix".

Use whatever exists, in this order. With no conversation history (a new session), rely on git, reviews and docs, and say which checks you couldn't do.

1. **This conversation:**
   - failures and their causes
   - wrong assumptions
   - tests that failed because the _test_ was wrong
   - things you had to look up twice
   - approval prompts that interrupted routine work
   - questions the user had to answer twice
2. **Git:** `git log --stat` for the range. Look for fix-up commits ("fix review findings", reverts), and files that were edited many times.
3. **Reviews:** reviewer findings in the reports, especially repeats of the same kind of finding across builds.
4. **Docs:** what was added to Gotchas, Assumptions and the spec's Decision log in the range, and what _should_ have been added but wasn't.

## 2. Find the problems

For each, say:

- **what happened**, with evidence (a commit, a quote, a test name)
- **what it cost:** time, a bug that shipped, or a bug caught late
- **the root cause in the environment:** a missing rule, a vague skill step, a missing Gotcha, a test-harness gap, a missing permission, an unclear spec

"The agent made a mistake" is not a root cause. Ask what would have prevented it.

## 3. Propose fixes, most severe first

Severity: **high** means a bug reached main or the user, a large amount of time was lost, or you found a **latent hazard** that could damage data or production even though it hasn't yet. **Medium** means it was caught by a test or review but cost a cycle. **Low** means friction.

For each, give the exact change:

- the file to edit, and the text to add or replace
- or a new test, a new Gotcha line, or a settings change

Mark each fix as either:

- **project:** only this app (a Gotcha, a spec correction, a seed fix)
- **template:** every future app would hit this (a skill step, a rule, a reference-harness change). Put these in a short list at the end, ready to apply to the template repository.

Keep it to the fixes that matter: 3–8 is typical. "No changes needed" is a valid result.

**For a rule, sharpen before you add.** Long rule files get followed less reliably, so first look for an existing rule that should have caught it, and change that one: widen its scope, add the example that was missing, or merge it with a neighbour that says the same thing from another side. Add a new rule only when no existing one is about the same failure. For a _template_ rule, say which existing rule you checked. The template caps each rules file and AGENTS.md (`scripts/template/check.mjs`), and a fix that would pass the cap means merging first.

## 4. Apply

Show the list, then **ask** which fixes to apply. Apply the chosen _project_ fixes and commit them: `chore(retro): <summary>`. The skills and the reviewer come from the Callista plugin, so a fix to one of them is a _template_ fix: never edit the installed plugin, because the next update replaces it. A fix marked **both** is applied here and also goes to the template.

Write the chosen _template_ fixes to `docs/retro-for-template.md` (append a dated section). For each fix: what happened, the evidence, the root cause, the existing rule you checked, and the proposed change. This is the record, and the brief for step 5. Don't edit the template from this app's checkout.

**Record the run** in the **Maintenance** section of docs/progress.md, even when nothing changed: replace this skill's line with the date, the short commit hash, and the milestone it followed. If the section is missing, add it before **Last checked**. That line is how later sessions know when it last ran; they don't remember. Commit it with the retro's fixes.

## 5. Open a pull request on the template

Only when step 4 wrote template fixes. **Ask:** "Open a pull request on the template with these N fixes?" If the user says no, stop: the notes file is the record.

1. **Prepare a checkout:** `node "<skill>/scripts/template-pr.mjs" prepare`. It reads the Template line, checks that your GitHub account can push to the template, and clones it fresh into a temp folder on a new branch (your own checkout of the template is never touched). If it prints `"ok":false`, tell the user its message, keep the notes file as the record, and stop: someone else's template, no `gh` login, and a non-GitHub template all end here.
2. **Hand the work to a fresh agent** (a subagent; it starts without this conversation, so give it everything). Its brief:
   - the checkout's path and branch from step 1, and that it must work only there
   - this retro's section of `docs/retro-for-template.md`, pasted in full
   - follow the template's `CONTRIBUTING.md`: sharpen an existing rule before adding one, stay under the word caps, state each rule generally with the incident kept to the CHANGELOG, and add one CHANGELOG entry per fix under `[Unreleased]` (what happened, why the existing rule missed it, what changed)
   - run the same checks as the template's CI (the steps in `.github/workflows/template-ci.yml`: the template check, the tests, shellcheck and Prettier) there, and fix what they report
   - commit on the branch with a message naming this app and milestone; **never push**
   - report: each fix and the file it changed, any fix it skipped and why, and the check results

   You may be asked once for permission to edit files in the temp folder, since it's outside this app.

3. **Show the user the result:** the agent's report, plus `git -C <dir> diff --stat <base>...HEAD`. Offer the full diff. If checks failed or a fix was skipped, say so plainly. Then **ask** before pushing.
4. **On yes:** with `<dir>` as the working directory, `git push -u origin <branch>`, then `gh pr create --repo <repo> --base <base> --head <branch> --title "Retro: <app> <milestone>" --body-file <file>`, with a body listing the fixes, the evidence for each, and the check results. Opening the PR is as far as it goes: merging is the user's call, after reviewing it on GitHub and seeing CI pass.
5. **Record it:** add `Applied: <PR URL>` under this retro's section in `docs/retro-for-template.md` and commit, so the same fixes are never sent twice. Delete the temp folder.
