# Reference: e2e + seed harness (Vite + React + IndexedDB)

For an app with no server, whose data lives in the browser. A test in the template applies these files (all but `ci.yml`) to the latest Vite and React every week, and also proves that the harness fails when it should. `$callista:bootstrap-project` copies and adapts them instead of writing a harness from scratch.

| File                   | Goes to                                                                  | What to adapt                                                            |
| ---------------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| `playwright.config.ts` | repo root                                                                | —                                                                        |
| `vitest.config.ts`     | repo root                                                                | the time zone, if you want another non-UTC one (keep the rest)           |
| `tsconfig.test.json`   | repo root                                                                | —                                                                        |
| `fixtures.ts`          | `e2e/`                                                                   | the import path of the test hooks                                        |
| `teardown.ts`          | `e2e/`                                                                   | —                                                                        |
| `smoke.spec.ts`        | `e2e/`                                                                   | the title, the h1 and the live-data assertion                            |
| `testHooks.ts`         | `src/dev/`                                                               | the import paths                                                         |
| `seed.ts`              | `src/db/`                                                                | the sample data, and one `add…` helper per main table                    |
| `seed-script.mts`      | `scripts/seed.mts`                                                       | the import paths                                                         |
| `screens.mjs`          | `scripts/`, plus `"screens": "node scripts/screens.mjs"` in package.json | the viewport widths                                                      |
| `ci.yml`               | `.github/workflows/`, from `../e2e-nextjs-sqlite/`                       | add `npm run build` before e2e: e2e builds a version with the test hooks |

Then change these by hand:

1. **`src/db/db.ts`** exports `createDb(name?)`, which opens the database with every schema version, and the type of that database. The app, the seed script and the tests all use it. With Dexie, write `import { Dexie } from "dexie"`: the default import fails type-checking in the scripts.
2. **`src/main.tsx`** installs the test hooks before it renders, only on the dev server and in e2e builds:
   ```ts
   if (import.meta.env.DEV || import.meta.env.VITE_E2E === "1") {
     const { installTestHooks } = await import("./dev/testHooks.ts");
     await installTestHooks(db);
   }
   ```
3. **`tsconfig.app.json`:** add `"exclude": ["src/**/*.test.ts", "src/**/*.test.tsx"]`.
4. **`tsconfig.json`:** add `{ "path": "./tsconfig.test.json" }` to `references`.
5. **`tsconfig.node.json`:** add `"DOM"` to `lib`, `"vite/client"` to `types`, and `"vitest.config.ts"`, `"playwright.config.ts"`, `"e2e"` and `"scripts/*.mts"` to `include`.
6. **`package.json` scripts:** `"build": "tsc -p tsconfig.app.json && vite build"`, `"typecheck": "tsc -b"`, `"test": "vitest run"`, `"e2e": "playwright test"`, `"db:seed": "node scripts/seed.mts"`, and a linter that fails on warnings (`oxlint --deny-warnings` with the current scaffold).
7. **`.gitignore`:** add `dist-*` and `test-results`.

Needs: `dexie`, and for development `@playwright/test`, `vitest`, `fake-indexeddb` and `@types/node`.

What it guarantees:

- **Test hooks never reach the build you deploy.** They're only bundled when `VITE_E2E=1`, and those builds go to folders of their own (`dist-e2e`, `dist-screens-…`) that are deleted afterwards. **Never set `VITE_E2E` where you deploy,** in the host's settings or a `.env` file: your real build would then have the hooks.
- **Test-first works:** `npm run build` type-checks app code only, so a red unit test for code that doesn't exist yet can't stop it. `npm run typecheck` still checks everything.
- **Every test starts with an empty database,** in a browser context of its own, so tests can run in parallel.
- **The hooks are waited for** before every call. They arrive after a dynamic import, which can finish after the page's `load`; calling them straight away fails now and then. If they never come, the error asks whether this is an e2e build.
- **Any console error fails the test.**
- **`reuseExistingServer: false`,** so tests never run against a stale server.
- **A port for each checkout,** worked out from its folder (20000–29999), so two worktrees can run e2e at the same time. `E2E_PORT` overrides it. The config needs ES modules (`"type": "module"`); in a CommonJS project, use `__dirname` instead of `import.meta.dirname`.
- **A run can't go on for hours:** `globalTimeout` stops it after 15 minutes. If it trips, check the machine's load first; a suite that really needs longer sets `E2E_GLOBAL_TIMEOUT=<ms>`.
- **Time-zone bugs fail everywhere,** and **unit tests can't read real user state:** they run in `America/New_York`, with the home and config folders pointing at one that doesn't exist.
- **`npm run db:seed` proves the sample data fits the schema** on a new database. To see that data in the app, run `npm run dev` and open `/?seed`: **this replaces the data in that browser's dev database.**
- **Screenshots for review:** `npm run screens -- <path> <name> [--seed]` saves `test-results/screenshots/<name>-<width>.png` at each viewport.
- `PW_CHANNEL=chrome` uses an installed Chrome when the Chromium download is blocked.
- **Live mode:** `E2E_BASE_URL=<url> npm run e2e -- --grep @live` tests a deployed site, with no local server and only `@live` tests. `$callista:deploy` uses it.
