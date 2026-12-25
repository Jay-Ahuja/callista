---
name: bootstrap-project
description: Set up a new app — scope, stack, scaffolding, unit + browser tests, seed data, commands, permissions, CI, and a verified fresh-clone check.
---

**Only the user starts this skill.** If they didn't type its name, stop here and reply with the command to type.

Below, `<skill>` is the folder this SKILL.md is in. Write out its full path in commands.

**Add Callista's files first.** Run `git init` if this folder isn't a repository yet, then `node "<skill>/scripts/setup.mjs" --app .`. It adds the files Callista needs and never changes one that's there. For each file under "kept yours" that isn't one of the project's own docs, compare the two and fold in what's missing, including the `Template:` line in AGENTS.md. Ask when they contradict each other.

**Check that git-guard is on: run `cat .env.git-guard-check`** (there's no such file). git-guard must refuse it. If it doesn't, nothing protects this project in Codex, so stop here. Run `node "<skill>/scripts/setup.mjs" --app .`, and fold in what's missing from any `.codex/` file under "kept yours". Then ask the user to start Codex again in this folder, trust it, approve git-guard with `/hooks`, and repeat their request.

Idea: (the text typed after this skill's name, or the request you started it for)

1. **Spec first.**
   - If an approved spec for this app is in `docs/specs/`, use it and skip the interview.
   - Otherwise, use the **`callista:grilling`** skill in **`quick`** mode to write `docs/specs/01-<app>-v1.md`. It covers why and who, scope and non-goals, core flows, and acceptance, and plans tracer-bullet milestones.
   - Use `full` mode if the user asks for it or the app is complex (accounts, payments, several kinds of user).
2. **Stack.** Use the **Preferred default stack** in docs/architecture.md unless the idea clearly needs something else. If a piece can't be installed here (blocked download, missing tool), pick the closest alternative and record why in Decisions.
3. **Propose** in one message: the stack, the folder structure, and the spec's milestones as the first `$callista:build` steps. The requirements are the spec, so just link to it. **Wait for approval.**
4. **Scaffold** with the stack's official tooling, kept minimal.
   - Pin the runtime: `.nvmrc` (or equivalent), `engines` in package.json, and the same version in CI. Resolve dependency conflicts by matching versions to the pinned runtime, never with `--force` or `--legacy-peer-deps`.
   - **Keep this project's AGENTS.md and CLAUDE.md.** Some scaffolders write their own (`create-next-app` does). Add what theirs says to the end of ours, with any `BEGIN`/`END` marker comments intact, because the framework rewrites the text between them. CLAUDE.md stays a one-line import of AGENTS.md.
   - **Framework docs:** if the scaffold ships agent instructions or bundled docs, read them now. Add each trap that affects this app to **Gotchas** in docs/architecture.md (e.g. caching defaults, renamed APIs, generated types). For React, add: e2e runs a production build, so StrictMode's double mount never happens there; after changing effect cleanup around an imperative library, check it once on the dev server with no console errors.
5. **Testing setup.** Start from the reference harness that fits; each has a README that says where files go and what to adapt, and each is tested weekly on the latest framework:
   - Next.js, or another app with a server and a database: `<skill>/references/e2e-nextjs-sqlite/`
   - Vite with its data in the browser (IndexedDB): `<skill>/references/e2e-vite-indexeddb/`
   - Another stack: keep the same guarantees and translate the code from the closer one.

   Copy only the files its README lists. The harness has:
   - Unit tests with the stack's standard runner.
   - **Browser tests with Playwright** (`@playwright/test`): `playwright.config` uses `webServer` to build and start the app on a dedicated port with an env var pointing at a **fresh temporary database per run**, and `reuseExistingServer: false`. Add `e2e/fixtures.ts` with two **automatic** fixtures (`{ auto: true }`): one resets the database before every test and exposes it for seeding, the other fails any test whose page logs a console error. Add delete-the-temp-database cleanup in `globalTeardown`. Add a smoke test: the home page loads with one h1, and a test that shows the page reads live data (seed it, reload, see the change). Install browsers with `npx playwright install chromium`; if that download is blocked, use an installed Chrome (`channel: "chrome"`) and record it in Gotchas.
   - **Data in the browser:** there's no server database, so the db fixture resets and seeds through test hooks the app installs on `window` in e2e builds only, and waits for them before every call.
   - **Prove the harness can fail:** temporarily break something the smoke test covers, confirm it goes red, then restore it.
   - **Formatting and pre-commit:** follow `<skill>/references/pre-commit/README.md`.
     - Add Prettier with `format`, `format:check` and a `check` that includes `format:check`.
     - Add a `.githooks/pre-commit`, installed by the `prepare` script, that checks the formatting of staged files, then lint and types.
     - Run `npm run format` once.
   - **Seed data:** `npm run db:seed` fills a database with realistic sample data **using the app's own migrations** (a script that imports the db module), so it works on a brand-new database. The seed module exports one helper per main entity (like `addBook`) for tests to create records with.
   - **Screenshots:** `npm run screens -- <path> <name> [--seed]` (the reference `screens.mjs`, in `scripts/`), which `$callista:build` uses to save screenshots for the reviewer.

6. **Wire up the workflow:**
   - Keep the `Template:` line that setup wrote at the top of AGENTS.md. `$callista:retro` uses it.
   - Write a short README for the app: what it is, how to run it (the Commands), and "Built with <the URL in the Template line>".
   - Fill in the Commands section of AGENTS.md with exact commands (including `e2e`, `db:seed`, `screens`, and a single `check` that runs lint, typecheck and unit tests).
   - Allow those commands in `.codex/rules/project.rules`, one line per command: `prefix_rule(pattern = ["npm", "run", "e2e"], decision = "allow")`. This runs them outside Codex's sandbox, which has no network, so list only this project's own scripts and never a bare `npm` or `npx`.
   - Update the `paths:` globs in .claude/rules/, and the matching list in AGENTS.md, to match the real folder layout.
   - CI on pull requests: install, lint, typecheck, unit tests, build, then e2e with browsers installed.
   - Fill in docs/requirements.md and docs/architecture.md (including Gotchas and Assumptions). Set docs/progress.md to "scaffolded" with the first milestone as next steps.
7. **Verify from a fresh clone.** Commit, then `git clone` into a temp folder, run install and every command in the Commands section (check, build, `e2e -- --repeat-each=2`, seed against a brand-new database file). Make sure no server is left running and no temp databases are left behind. All must pass with **zero warnings**. Fix and repeat until a fresh clone is green, then delete the temp folder.

Report: what was set up, the commands, the fresh-clone results, the Gotchas found, and the first `$callista:build` to run. Never invent results.
