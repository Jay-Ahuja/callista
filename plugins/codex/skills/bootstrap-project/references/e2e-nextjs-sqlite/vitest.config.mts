import { tmpdir } from "node:os";
import { join } from "node:path";
import { defineConfig } from "vitest/config";

// Per-user state points at a folder that does not exist, so a dependency a test forgot to inject
// fails on every machine instead of reading the developer's own config and failing only in CI.
const noUserState = join(tmpdir(), "vitest-no-user-state");

export default defineConfig({
  resolve: { alias: { "@": import.meta.dirname } },
  test: {
    env: {
      // Run tests in a non-UTC zone so UTC-vs-local date bugs fail here and in CI (which runs in UTC).
      TZ: "America/New_York",
      APPDATA: noUserState,
      LOCALAPPDATA: noUserState,
      HOME: noUserState,
      USERPROFILE: noUserState,
      XDG_CONFIG_HOME: noUserState,
    },
    environment: "node",
    include: ["**/*.test.ts"],
    exclude: ["node_modules", ".next", ".claude", "e2e"],
  },
});
