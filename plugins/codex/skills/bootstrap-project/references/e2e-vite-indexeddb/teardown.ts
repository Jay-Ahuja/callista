import fs from "node:fs";
import path from "node:path";

/** The data went with each test's browser context. Delete the e2e build: it has test hooks and must never be deployed. */
export default function teardown() {
  if (process.env.E2E_BASE_URL) return;
  fs.rmSync(path.resolve(import.meta.dirname, "..", "dist-e2e"), { recursive: true, force: true });
}
