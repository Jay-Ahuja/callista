import type { ShelfDb } from "../db/db.ts";
import { reset, seed } from "../db/seed.ts";

/** What e2e tests call through `window.__e2e`. Only bundled in dev and e2e builds (see main.tsx). */
export interface E2eHooks {
  seed(): Promise<void>;
  reset(): Promise<void>;
}

declare global {
  interface Window {
    __e2e?: E2eHooks;
  }
}

export async function installTestHooks(db: ShelfDb): Promise<void> {
  window.__e2e = { seed: () => seed(db), reset: () => reset(db) };
  // For you, on the dev server: open /?seed to load the sample data.
  const url = new URL(window.location.href);
  if (import.meta.env.DEV && url.searchParams.has("seed")) {
    await seed(db);
    url.searchParams.delete("seed");
    window.history.replaceState(null, "", url);
  }
}
