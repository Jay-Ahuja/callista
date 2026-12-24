// npm run db:seed: runs the app's own seed through the app's own schema on a brand-new database, and
// prints what it wrote. The app's data lives in the browser, so to load the sample data there, run
// `npm run dev` and open /?seed.
import "fake-indexeddb/auto";
import { createDb } from "../src/db/db.ts";
import { seed } from "../src/db/seed.ts";

const db = createDb(`seed-check-${Date.now()}`);
await seed(db);
const counts = await Promise.all(db.tables.map(async (t) => `${t.name}: ${await t.count()}`));
console.log(`Seeded a fresh database (${counts.join(", ")}).`);
console.log("To load this sample data in the app: npm run dev, then open http://localhost:5173/?seed");
await db.delete();
