---
name: polish
description: Quality pass on the running app before showing it to anyone — screenshots of every state, responsiveness, accessibility, perceived speed, copy and rough edges. Use when the user wants the app or a screen to look or feel finished.
---

Below, `<skill>` is the folder this SKILL.md is in. Write out its full path in commands.

**If AGENTS.md has no `Template:` line, this project isn't set up for Callista, so don't follow this skill.** If the user typed its name, tell them to type `$callista:bootstrap-project <idea>` first. Otherwise carry on with their request the way you would without it.

**Check that git-guard is on: run `cat .env.git-guard-check`** (there's no such file). git-guard must refuse it. If it doesn't, nothing protects this project in Codex, so stop here. Run `node "<skill>/../bootstrap-project/scripts/setup.mjs" --app .`, and fold in what's missing from any `.codex/` file under "kept yours". Then ask the user to start Codex again in this folder, trust it, approve git-guard with `/hooks`, and repeat their request.

Polish: (the text typed after this skill's name, or the request you started it for) (if empty, the screens touched by recent commits).

1. **Capture every state** with a Playwright spec: create `e2e/polish.spec.ts` or extend it, run it with `npm run e2e`, and seed history with the project's seed helper. For each screen in scope, screenshot:
   - normal, loading, empty and error states
   - long and unusual content (a 60-character word with no spaces, many items)
   - signed out, if relevant

   Take each at **375px and desktop**, in **light and dark**. Save them to `test-results/polish/` (gitignored).

2. **Look at every screenshot** (open the images), then check:
   - No horizontal overflow; nothing clipped or cramped. Do labels and buttons squeeze the content on phones?
   - Spacing, alignment and typography consistent with the design tokens.
   - **Accessibility:**
     - Tab through each screen; focus is visible and in a sensible order.
     - Every control's accessible name is unique and specific ("Delete Run 5k", not just "Delete").
     - Inputs have labels, there's one h1, and contrast is enough.
     - Check computed styles after transitions settle, because a transition can make a focus ring fade in from the wrong color.
   - **Copy:** clear, no placeholders, helpful error messages.
   - **Perceived speed:**
     - Actions give instant feedback, using optimistic updates where it's safe.
     - Measure inside the page with an artificial network delay, by wrapping `fetch` in `addInitScript`.
   - No console errors or failed requests.
3. **Fix** what is clearly wrong and low-risk. Ask before anything that changes the design direction or behavior.
4. Run checks and e2e, commit, and capture after screenshots of what changed. Note new Gotchas.

Report: fixes made (before/after paths), issues left for the user's judgment, and anything you couldn't check.
