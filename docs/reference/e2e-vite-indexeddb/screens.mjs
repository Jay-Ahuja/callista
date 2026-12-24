// npm run screens -- <path-and-query> <name> [--seed]
// Full-page screenshots of one page, for a reviewer, without a throwaway test or a hand-started server.
// Builds the app with its test hooks into a folder of its own, serves it on a free port, saves
// test-results/screenshots/<name>-<width>.png at each viewport (each in a new browser context, so a new
// database, seeded with --seed), then stops the server and deletes the build. test-results/screenshots/
// is outside Playwright's outputDir, so `npm run e2e` doesn't empty it.
import { chromium } from "@playwright/test";
import fs from "node:fs";
import { build, preview } from "vite";

const VIEWPORTS = [375, 1280]; // adapt: the app's real viewport widths
const HEIGHT = 800;

const args = process.argv.slice(2);
const seed = args.includes("--seed");
const [target, name] = args.filter((a) => a !== "--seed");
if (!target?.startsWith("/") || !name) {
  console.error(
    "Usage: npm run screens -- <path-and-query> <name> [--seed]   e.g. npm run screens -- /books home",
  );
  process.exit(1);
}

const outDir = `dist-screens-${process.pid}`;
process.env.VITE_E2E = "1";
let server, browser;
try {
  await build({ build: { outDir }, logLevel: "warn" });
  server = await preview({ build: { outDir }, preview: { port: 0 }, logLevel: "warn" });
  const base = `http://localhost:${server.httpServer.address().port}`;
  browser = await chromium.launch({ channel: process.env.PW_CHANNEL || undefined });
  fs.mkdirSync("test-results/screenshots", { recursive: true });
  for (const width of VIEWPORTS) {
    const page = await browser.newPage({ viewport: { width, height: HEIGHT } });
    if (seed) {
      await page.goto(base);
      await page.waitForFunction(() => window.__e2e !== undefined, null, { timeout: 5_000 });
      await page.evaluate(() => window.__e2e.seed());
    }
    await page.goto(base + target, { waitUntil: "networkidle" });
    const file = `test-results/screenshots/${name}-${width}.png`;
    await page.screenshot({ path: file, fullPage: true });
    console.log(file);
    await page.close();
  }
} finally {
  await browser?.close();
  await server?.close();
  fs.rmSync(outDir, { recursive: true, force: true });
}
