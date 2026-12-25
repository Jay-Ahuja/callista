import { defineConfig, devices } from "@playwright/test";
import { createHash } from "node:crypto";

// The app keeps its data in the browser's IndexedDB. Every test gets a new browser context, so its own
// empty database; the `db` fixture (e2e/fixtures.ts) also clears it before each test.
// A port of its own for each checkout, so two worktrees can run their tests at once. It comes from this folder's path,
// not from asking for a free one: Playwright loads this file again in every worker, and each must get the same port.
const folder = import.meta.dirname;
const hash = createHash("sha256").update(folder).digest().readUInt32BE();
const PORT = Number(process.env.E2E_PORT ?? 20_000 + (hash % 10_000));
// Live mode: E2E_BASE_URL=https://your-app.example npm run e2e -- --grep @live
// Tests a deployed site: no local server, and only tests tagged @live (read-only, no seeding).
const LIVE_URL = process.env.E2E_BASE_URL;
// E2E builds go to their own folder, so a build with test hooks is never deployed by mistake.
const OUT_DIR = "dist-e2e";

export default defineConfig({
  testDir: "e2e",
  // Playwright empties outputDir at the start of every run. Keeping it off
  // test-results/ means the screenshots a reviewer is pointed at still exist.
  outputDir: "test-results/pw-output",
  // Against a deployed site, ONLY @live tests may run, even if someone forgets --grep.
  grep: LIVE_URL ? /@live/ : undefined,
  globalTeardown: "./e2e/teardown.ts",
  fullyParallel: true, // each test has its own browser context, so its own database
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
        command: `npx vite build --outDir ${OUT_DIR} && npx vite preview --outDir ${OUT_DIR} --port ${PORT} --strictPort`,
        url: `http://localhost:${PORT}`,
        reuseExistingServer: false, // never test against a stale server
        timeout: 180_000,
        env: { VITE_E2E: "1" }, // bundles the test hooks (src/main.tsx)
      },
});
