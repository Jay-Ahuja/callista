import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { createDb } from "./db/db.ts";

const db = createDb();

// Test hooks are only in the dev server and e2e builds, never in the build you deploy.
if (import.meta.env.DEV || import.meta.env.VITE_E2E === "1") {
  const { installTestHooks } = await import("./dev/testHooks.ts");
  await installTestHooks(db);
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App db={db} />
  </StrictMode>,
);
