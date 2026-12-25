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

**Test first, and prove every check can fail.** For behaviour and bug fixes, write the test first and watch it fail for the right reason (red), make it pass (green), then refactor. Red only proves a test fails _now_: while a feature is missing, a test that passes with half of it broken is red too. So:

- **Break it on purpose.** For tests written after the code, and every guard (an early return, a flag or bounds check), see the test pass, then break the key line and run the suite: it must fail for that reason. Nothing red means a missing test or dead code. Break with a marker (`BROKEN`), restore by reversing that edit, and check the marker count is 0 (`git checkout` skips untracked files).
- **Keep the promise in its name.** Every behaviour in the title ("read, then unread") is exercised and asserted, and so is the setup it varies: a test "as an admin" first asserts that the user is one. Ask what one-line bug would slip past, and catch it.
- **When the right result looks like nothing happened** ("still failed", "unchanged", "skipped"), make the starting state differ from the expected end (a different error, a marker value), or doing nothing passes.
- **When a library decides the outcome,** put the contrasting case in the same test (accepted input next to rejected) and assert on what the user sees, not the library's DOM.

**Failure paths are part of the slice.** Every `catch`, guard clause and error return has a test before the slice is committed. Cover a dependency that is slow, unreachable or answers late. When a new caller reuses existing code, test it with the state only that caller brings (an existing record, a file already made).

**A fake proves only what it can do.** Fake a platform or library API (the OS, a registry, a third-party client) from output read once from the real thing, and say in the test where and when: docs can be wrong. If you can't read it, record the shape as an Assumption. Assert "we never do X" against something that could do X (the real interface or source): a fake without that method passes trivially.

**Tests neither read real user state nor depend on it,** unit and e2e alike. Inject state, never the developer's own config. When a global resource the real app may hold (a hotkey, a port, a lock) is unavailable, say so in the failure. The unit test config points `APPDATA`, `LOCALAPPDATA`, `HOME`, `USERPROFILE` and `XDG_CONFIG_HOME` at a missing folder, so a forgotten injection fails everywhere, not only in CI.

**Every test starts from a known state, built with the app's own code.** Create records with the seed module's helpers (one per main entity, such as `addBook(db, …)`), never hand-written SQL, so a new required field changes one function. Load sample data with `npm run db:seed` or a fixture that uses the app's migrations.

**Generated or imported data is code.** On every committed output, test the invariants (required fields non-empty, keys unique, references resolve, nothing that gives the answer away) and spot-check a sample against a trusted source; build counts prove nothing. Put a data fix or check where every output of the same source passes through. Before a saved format or schema changes, commit a real old-version file as a fixture; never regenerate it.

**Browser (e2e) tests:**

- Use the project's runner (`npm run e2e`), which starts the server with a fresh database. Never start, kill or reuse servers inside tests, or delete a database a running server has open.
- Fixtures that reset state are automatic (`{ auto: true }`). Check for order dependence with `npm run e2e -- --repeat-each=2`.
- Select like a user: `getByRole` / `getByLabel` with accessible names; assert input text with `toHaveValue`.
- Frameworks may keep hidden copies of earlier pages and add live regions (a route announcer with `role="alert"`): scope locators to visible elements or a container, and filter alerts by text.
- Wait on outcomes (`toBeVisible`, `toHaveURL`, `toHaveAttribute`), never fixed sleeps.
- To test slow networks, delay inside the page (wrap `fetch` with `page.addInitScript`); blocking a route handler can stall the runner and fake timings.
