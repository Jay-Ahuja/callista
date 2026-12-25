import { defineConfig, devices } from "@playwright/test";
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";

// One fresh database per run. Set once in the runner process; workers and the
// web server inherit it, so tests and app always point at the same file.
process.env.SHELF_DB ??= path.join(os.tmpdir(), `shelf-e2e-${process.pid}-${Date.now()}.db`);
// A port of its own for each checkout, so two worktrees can run their tests at once. It comes from this folder's path,
// not from asking for a free one: Playwright loads this file again in every worker, and each must get the same port.
const folder = import.meta.dirname;
const hash = createHash("sha256").update(folder).digest().readUInt32BE();
const PORT = Number(process.env.E2E_PORT ?? 20_000 + (hash % 10_000));
// Live mode: E2E_BASE_URL=https://your-app.example npm run e2e -- --grep @live
// Tests a deployed site: no local server, and only tests tagged @live (read-only, no seeding).
const LIVE_URL = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: "e2e",
  // Playwright empties outputDir at the start of every run. Keeping it off
  // test-results/ means the screenshots a reviewer is pointed at still exist.
  outputDir: "test-results/pw-output",
  // Against a deployed site, ONLY @live tests may run, even if someone forgets --grep.
  grep: LIVE_URL ? /@live/ : undefined,
  globalTeardown: "./e2e/teardown.ts",
  fullyParallel: false, // one shared database per run
  workers: 1,
  // Stops a run that hangs or crawls (15 min; E2E_GLOBAL_TIMEOUT=<ms> overrides it).
  // If it trips, check the machine's load first, before suspecting the tests.
  globalTimeout: Number(process.env.E2E_GLOBAL_TIMEOUT ?? 15 * 60_000),
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: LIVE_URL ?? `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    // Bundled Chromium by default. Set PW_CHANNEL=chrome to use an installed Chrome
    // (see Gotchas: browser download blocked in some environments).
    channel: process.env.PW_CHANNEL || undefined,
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: LIVE_URL
    ? undefined
    : {
        command: `npm run build && npm run start -- -p ${PORT}`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: false, // never test against a stale server
        timeout: 180_000,
        env: { SHELF_DB: process.env.SHELF_DB },
      },
});
