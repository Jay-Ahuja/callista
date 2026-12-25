import { test as base, expect } from "@playwright/test";
import type { E2eHooks } from "../src/dev/testHooks.ts";

/**
 * `db`: the page's IndexedDB, reached through the app's own code. Automatic: EVERY test starts on "/"
 * with an empty database, whether or not it asks for `db`. Call `db.seed()` for sample data, then reload.
 * `consoleErrors`: fails the test if the page logs a console error.
 */
export const test = base.extend<{ db: E2eHooks; consoleErrors: string[] }>({
  db: [
    // Asks for consoleErrors so that it listens before this opens the page.
    async ({ page, consoleErrors: _listening }, provide) => {
      if (process.env.E2E_BASE_URL) {
        // Live mode: never touch any database. A @live test that asks for `db` fails loudly.
        const refuse = () => {
          throw new Error("The db fixture is disabled against a deployed site (E2E_BASE_URL).");
        };
        await provide({ seed: refuse, reset: refuse });
        return;
      }
      // The hooks are installed after a dynamic import, which can finish after "load": wait for them
      // before every call, also after a test reloads the page.
      const call = async (hook: keyof E2eHooks) => {
        try {
          await page.waitForFunction(() => window.__e2e !== undefined, null, { timeout: 5_000 });
        } catch {
          throw new Error("window.__e2e missing after 5 s: is this an e2e build (VITE_E2E=1)?");
        }
        await page.evaluate((h) => window.__e2e![h](), hook);
      };
      await page.goto("/");
      await call("reset");
      await provide({ seed: () => call("seed"), reset: () => call("reset") });
    },
    { auto: true },
  ],
  consoleErrors: [
    async ({ page }, provide) => {
      const errors: string[] = [];
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      page.on("pageerror", (e) => errors.push(e.message));
      await provide(errors);
      expect(errors, "console errors").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
