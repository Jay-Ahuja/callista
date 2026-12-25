#!/usr/bin/env bash
# Weekly smoke test: does docs/reference/e2e-vite-indexeddb/ still work on a fresh, latest Vite + React app?
# Scaffolds an app, applies the reference files the way their README says, then runs every check.
#   bash tests/template/harness-smoke-vite.sh       (set PW_CHANNEL=chrome to use an installed Chrome)
# The pre-commit check is the same for every stack; harness-smoke.sh tests it.
set -euo pipefail
TEMPLATE="$(cd "$(dirname "$0")/../.." && pwd)"
REF="$TEMPLATE/docs/reference/e2e-vite-indexeddb"
PRE="$TEMPLATE/docs/reference/pre-commit"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
step() { printf '\n== %s\n' "$*"; }

step "Scaffold the latest Vite + React"
cd "$WORK"
npm create --yes vite@latest app -- --template react-ts --no-interactive >/dev/null
cd app
git init -q && git config user.email smoke@example.com && git config user.name smoke

step "Overlay the fixture app"
rm -rf src && cp -R "$TEMPLATE/tests/template/fixture-app-vite/src" src

step "Apply docs/reference as its README says"
mkdir -p e2e scripts src/dev
cp "$REF/playwright.config.ts" "$REF/vitest.config.ts" "$REF/tsconfig.test.json" .
cp "$REF/fixtures.ts" "$REF/teardown.ts" "$REF/smoke.spec.ts" e2e/
cp "$REF/testHooks.ts" src/dev/
cp "$REF/seed.ts" src/db/
cp "$REF/seed-script.mts" scripts/seed.mts
cp "$REF/screens.mjs" scripts/
cp "$PRE/.prettierrc.json" "$PRE/.prettierignore" .
printf 'dist-*\ntest-results\n' >>.gitignore
node - <<'JS'
const fs = require("fs");
const change = (file, edit) => {
  // the scaffold's tsconfig files have comments
  const json = JSON.parse(fs.readFileSync(file, "utf8").replace(/^\s*\/\*.*\*\/$/gm, ""));
  edit(json);
  fs.writeFileSync(file, JSON.stringify(json, null, 2) + "\n");
};
change("package.json", (pkg) => {
  if (!/oxlint/.test(pkg.scripts.lint)) throw new Error(`the scaffold's linter changed: ${pkg.scripts.lint}`);
  Object.assign(pkg.scripts, {
    build: "tsc -p tsconfig.app.json && vite build",
    lint: "oxlint --deny-warnings",
    typecheck: "tsc -b",
    test: "vitest run",
    e2e: "playwright test",
    "db:seed": "node scripts/seed.mts",
    screens: "node scripts/screens.mjs",
    format: "prettier --write .",
    "format:check": "prettier --check .",
    check: "npm run format:check && npm run lint && npm run typecheck && npm test",
  });
});
change("tsconfig.app.json", (ts) => (ts.exclude = ["src/**/*.test.ts", "src/**/*.test.tsx"]));
change("tsconfig.json", (ts) => ts.references.push({ path: "./tsconfig.test.json" }));
change("tsconfig.node.json", (ts) => {
  ts.compilerOptions.lib.push("DOM");
  ts.compilerOptions.types.push("vite/client");
  ts.include.push("vitest.config.ts", "playwright.config.ts", "e2e", "scripts/*.mts");
});
fs.writeFileSync("index.html", fs.readFileSync("index.html", "utf8").replace(/<title>.*<\/title>/, "<title>Shelf</title>"));
JS
npm install --silent dexie@latest
npm install --silent -D @types/node@^22 vitest@latest @playwright/test@latest prettier@latest fake-indexeddb@latest
VITE_VERSION="$(node -p 'require("vite/package.json").version')"
echo "Vite $VITE_VERSION"
if [ -z "${PW_CHANNEL:-}" ]; then npx playwright install --with-deps chromium >/dev/null; fi
npm run --silent format >/dev/null

step "check (format, lint 0 warnings, typecheck, unit tests)"
npm run --silent check

step "seed a brand-new database"
npm run --silent db:seed | tee seed.log
grep -q "books: 4" seed.log || { echo "db:seed did not write the sample data"; exit 1; }
rm seed.log

step "build: works while a unit test is red, and has no test hooks in it"
printf 'import { nothing } from "./not-written-yet.ts";\nnothing();\n' > src/red.test.ts
npm run --silent build
if npm run --silent typecheck >/dev/null 2>&1; then echo "typecheck skipped the tests"; exit 1; fi
rm src/red.test.ts
if grep -rq "__e2e" dist; then echo "the production build contains the test hooks"; exit 1; fi

step "e2e twice in a row (order independence), and the build with test hooks is gone afterwards"
npx playwright test --repeat-each=2
if [ -e dist-e2e ]; then echo "teardown left dist-e2e behind"; exit 1; fi

step "the fixtures catch a console error and a missing test hook"
cat > e2e/broken.spec.ts <<'TS'
import { test } from "./fixtures.ts";
test("logs an error", async ({ page }) => {
  await page.evaluate(() => console.error("broken on purpose"));
});
TS
OUT="$(npx playwright test broken 2>&1)" && { echo "a console error did not fail the test"; exit 1; }
echo "$OUT" | grep -q "broken on purpose" || { echo "failed for another reason: $OUT"; exit 1; }
cat > e2e/broken.spec.ts <<'TS'
import { test, expect } from "./fixtures.ts";
test("uses the page it was given", async ({ page }) => {
  await expect(page.locator("h1")).toHaveCount(1);
});
TS
cp src/main.tsx main.bak
echo 'console.error("broken while loading");' >> src/main.tsx
OUT="$(npx playwright test broken 2>&1)" && { echo "a console error during the first page load did not fail the test"; exit 1; }
echo "$OUT" | grep -q "broken while loading" || { echo "failed for another reason: $OUT"; exit 1; }
mv main.bak src/main.tsx
rm e2e/broken.spec.ts
sed -i.bak 's/env: { VITE_E2E: "1" }/env: { VITE_E2E: "0" }/' playwright.config.ts
OUT="$(npx playwright test 2>&1)" && { echo "a build without hooks did not fail the tests"; exit 1; }
echo "$OUT" | grep -q "is this an e2e build" || { echo "failed for another reason: $OUT"; exit 1; }
mv playwright.config.ts.bak playwright.config.ts

step "screens: seeded screenshots at every viewport, no build left behind"
npm run --silent screens -- / home --seed
for w in 375 1280; do test -s "test-results/screenshots/home-$w.png" || { echo "screens did not save home-$w.png"; exit 1; }; done
if ls -d dist-screens-* >/dev/null 2>&1; then echo "screens left a build behind"; exit 1; fi

step "live mode: only @live tests may run, against the real build"
PORT=4778
npx vite preview --port "$PORT" --strictPort >/dev/null 2>&1 &
SERVER=$!
for _ in $(seq 1 60); do curl -s -o /dev/null "http://localhost:$PORT" && break; sleep 0.5; done
OUT="$(E2E_BASE_URL="http://localhost:$PORT" npx playwright test 2>&1)" || { echo "$OUT"; kill "$SERVER"; exit 1; }
kill "$SERVER"
echo "$OUT" | tail -3
echo "$OUT" | grep -q "1 passed" || { echo "live mode ran the wrong tests"; exit 1; }

printf '\nVite harness smoke: PASS on Vite %s\n' "$VITE_VERSION"
