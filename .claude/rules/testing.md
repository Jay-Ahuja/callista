---
paths:
  - "**/tests/**/*"
  - "**/test_*.py"
  - "**/*.test.*"
  - "**/*.spec.*"
  - "e2e/**/*"
  - "playwright.config.*"
---

Test observable behaviour, failure paths and regressions. Keep tests deterministic; never weaken an assertion to make it pass.

**Test first, and prove every check can fail.** For behaviour and bug fixes, write the test first and watch it fail for the right reason (red), make it pass (green), then refactor. Red only proves a test fails _now_: while a feature is missing, even a test that would pass with half of it broken is red. So:

- **Break it on purpose.** For a test written after the code, and for every guard (an early return, a flag or bounds check), break the key line and run the suite. Nothing red means a missing test or dead code. Break with a marker (`BROKEN`), restore by reversing that edit, and check the marker count is 0 (`git checkout` does nothing for an untracked file).
- **Keep the promise in its name.** Every behaviour in the title ("read, then unread") is exercised and asserted. Ask what one-line bug would slip past, and catch it.
- **When the right result looks like nothing happened** ("still failed", "unchanged", "skipped"), make the starting state differ from the expected end (a different error, a marker value), or doing nothing passes.
- **When a library decides the outcome,** there's no line of yours to break: put the contrasting case in the same test (accepted input next to rejected) and assert on what the user sees, not the library's DOM.

**Failure paths are part of the slice.** A method with a `catch`, a guard clause or an error return isn't finished until each branch has a test, written before the slice is committed. Cover a dependency that is slow, unreachable or answers late. When a new caller reuses existing code, test it with the state only that caller brings (an existing record, a file already made).

**A fake proves only what it can do.** Build a fake of a platform or library API (the OS, a registry, a third-party client) from output read once from the real thing, and say in the test where and when it was seen: a fake built from the docs can't catch the docs being wrong. If the real output can't be read, record the shape as an Assumption. Assert "we never do X" against something that could really do X (the real interface, or the source): `not.toContain("transition")` passes trivially against a fake with no transition method.

**Tests neither read real user state nor depend on it,** unit and e2e alike. Inject state rather than reading the developer's own config. When a global resource the real app may hold (a hotkey, a port, a lock) is unavailable, say so in the failure. The unit test config points `APPDATA`, `LOCALAPPDATA`, `HOME`, `USERPROFILE` and `XDG_CONFIG_HOME` at a folder that doesn't exist, so an optional dependency left uninjected fails on every machine, not only in CI.

**Every test starts from a known state, built with the app's own code.** Create records with the seed module's helpers (one per main entity, such as `addBook(db, …)`), never inline `INSERT`s or hand-written SQL, so a new required field changes one function. Load sample data with `npm run db:seed` or a fixture that uses the app's migrations.

**Browser (e2e) tests:**

- Use the project's runner (`npm run e2e`): it starts the server with a fresh database each run. Never start, kill or reuse servers inside tests, or delete a database a running server has open.
- Fixtures that reset state are automatic (`{ auto: true }`), so every test gets a clean database. Check for order dependence with `npm run e2e -- --repeat-each=2`.
- Select like a user: `getByRole` / `getByLabel` with accessible names; assert input text with `toHaveValue`.
- Frameworks may keep hidden copies of earlier pages and render their own live regions (a route announcer with `role="alert"`): scope locators to visible elements or a container, and filter alerts by text.
- Wait on outcomes (`toBeVisible`, `toHaveURL`, `toHaveAttribute`), never fixed sleeps.
- To test slow networks, delay inside the page (wrap `fetch` with `page.addInitScript`); blocking a route handler can stall the runner and fake the timings.
