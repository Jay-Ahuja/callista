# Contributing

Thanks for helping improve the template. One rule matters more than the others: **every change is checked on a real project**, not just read through. This template's history is full of instructions that read well and failed the first time they ran.

## What makes a good change

- **It starts from a real problem.** A command did the wrong thing, a bug slipped past a test or review, or time was lost. `/retro` in your app writes these to `docs/retro-for-template.md`, and if you can push to the template it opens the pull request itself (`retro/<app>-<date>`), with the evidence for each fix in its description.
- **The fix is in the environment,** not a reminder to "be more careful": a skill step, a rule, a hook, a check, a reference file.
- **It's small and specific.** Name the exact file and the exact text.

## How to make one

1. Open an issue first for anything bigger than a wording fix ("New skill or improvement").
2. Make the change on a branch. Keep skills short, with numbered steps, a stopping point where the user decides, and a fixed report at the end.
3. **Verify it in a real app** made from this template (or a copy of [Hanzi Writer](https://github.com/Jay-Ahuja/hanzi-writer)). Say in the PR what you ran and what happened.
4. Run the template's own checks:
   ```sh
   node scripts/template/check.mjs
   node --test tests/template/*.test.mjs
   # only if docs/reference/ changed; a few minutes each
   bash tests/template/harness-smoke.sh
   bash tests/template/harness-smoke-vite.sh
   # only if AGENTS.md, a skill or the reviewer changed; uses your paid quota
   node tests/template/behaviour/run.mjs claude
   node tests/template/behaviour/run.mjs codex
   ```
5. Add a CHANGELOG entry under `## [Unreleased]`: what changed, and the problem that prompted it.

## One source, three agents

Edit skills, subagents and hooks in `.claude/`, then run `node scripts/agent-files.mjs` and commit the copies it writes to `.agents/` and `.codex/`. Never edit a copy: each one says "Generated from" at the top, and CI fails when it doesn't match. Rules every agent needs go in `AGENTS.md`, not `CLAUDE.md`. Write "the agent" or "you", not "Claude", unless it really is only about Claude Code.

A change to the git-guard hook has to hold in every agent's format; `tests/template/agents.test.mjs` covers them.

## The plugins

`plugins/` holds the Claude Code, Codex and Antigravity plugins, and is built too: after `scripts/agent-files.mjs`, run `node scripts/template/plugins.mjs` and commit what it writes. Never edit `plugins/` by hand. CI fails when it's out of date.

- **Different wording for a plugin** goes in `scripts/template/plugin-edits.mjs`. The build stops when the text an edit replaces has changed, so a reworded skill can't quietly lose its edit.
- **A file a skill reads or runs** goes in `BUNDLES` there, which copies it into that skill's folder. The build stops when a skill mentions a template file that isn't bundled.
- **A new file every app needs** goes in `APP_FILES` in `scripts/template/plugins.mjs`; `scripts/template/setup.mjs` adds it to new apps.

## Writing skills

- **Frontmatter:**
  - `name` must match the folder.
  - `description` says when to use the skill.
  - Quote any value that starts with `[`, or YAML reads it as a list. The check catches this.
- **Skills only the user should start** (anything that merges, deploys, restructures the project or opens a pull request) get `disable-model-invocation: true` a place in the "Only the user starts" list in AGENTS.md, and the same first line as the others. **Every other skill** says in its `description` when to use it, gets a row in the Workflow table there, because Codex shows the model only skill names, and a `Skill(<name>)` pair in `.claude/settings.json`. **Techniques other skills reuse** get `user-invocable: false` (like `grilling`).
- **A user-invoked skill never runs another user-invoked one.** Put the shared part in a background skill instead.
- **Point at files that exist.** The check fails on a backticked path that doesn't.
- **Be clear about what's enforced and what's only asked.** If something must never happen, enforce it in `settings.json`, the git-guard hook or CI, not in prose alone.

## Where things live

`template.json` is the map. **templateOnly** files never reach apps. **managed** files are kept in sync by `/template-sync`. **merged** files are partly the app's, so changes to them reach apps as diffs to fold in, never as overwrites. **generated** files are never synced: `scripts/agent-files.mjs` writes them again in the app. A new file belongs in one of these lists, or it belongs to apps. (The template's own LICENSE and CHANGELOG are template-only, so they don't become each app's. Apps carry `.claude/LICENSE` for the template files they contain.)
